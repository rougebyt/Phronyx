alter table public.model_registry
  add column if not exists artifact_path text;

alter table public.ai_recommendations
  add column if not exists raw_output jsonb;

create or replace view public.mv_school_aggregate_features
with (security_invoker = true)
as
with student_counts as (
  select
    s.id as school_id,
    s.data_mode,
    count(st.id) filter (
      where st.enrollment_status in ('enrolled', 'transferred_in')
    )::integer as total_enrolled,
    count(st.id) filter (
      where st.enrollment_status in ('enrolled', 'transferred_in')
        and st.gender = 'female'
    )::integer as enrolled_female,
    count(st.id) filter (
      where st.enrollment_status in ('enrolled', 'transferred_in')
        and st.gender = 'male'
    )::integer as enrolled_male
  from public.schools s
  left join public.students st
    on st.school_id = s.id
   and st.data_mode = s.data_mode
  group by s.id, s.data_mode
),
teacher_counts as (
  select
    s.id as school_id,
    s.data_mode,
    count(t.id) filter (
      where t.is_active and t.employment_status <> 'terminated'
    )::integer as total_teachers,
    count(t.id) filter (
      where t.is_active
        and t.employment_status <> 'terminated'
        and t.qualification_level is not null
    )::integer as qualified_teachers
  from public.schools s
  left join public.teachers t
    on t.assigned_school_id = s.id
   and t.data_mode = s.data_mode
  group by s.id, s.data_mode
),
attendance_counts as (
  select
    a.school_id,
    a.data_mode,
    count(*) filter (
      where a.event_date >= current_date - 30
        and a.event_date <= current_date
        and a.status <> 'excused'
    ) as attendance_events_30d,
    count(*) filter (
      where a.event_date >= current_date - 30
        and a.event_date <= current_date
        and a.status in ('present', 'late')
    ) as attended_events_30d
  from public.attendance_events a
  group by a.school_id, a.data_mode
),
textbook_stock as (
  select
    r.school_id,
    r.data_mode,
    sum(case
      when r.event_type in ('delivery', 'return') then r.quantity
      when r.event_type in ('issue', 'loss') then -r.quantity
      else 0
    end)::double precision as textbook_stock_estimate
  from public.resource_events r
  where lower(r.resource_type) like '%textbook%'
  group by r.school_id, r.data_mode
)
select
  s.id as school_id,
  s.data_mode,
  sc.total_enrolled,
  sc.enrolled_female,
  tc.total_teachers,
  tc.qualified_teachers,
  sc.total_enrolled::double precision / nullif(tc.total_teachers, 0)
    as student_teacher_ratio,
  ac.attended_events_30d::double precision / nullif(ac.attendance_events_30d, 0)
    as school_attendance_rate_30d,
  ts.textbook_stock_estimate::double precision as textbook_stock_estimate,
  sc.enrolled_female::double precision / nullif(sc.enrolled_male, 0)
    as gender_parity_index,
  s.has_electricity,
  s.has_water,
  s.has_latrine
from public.schools s
join student_counts sc
  on sc.school_id = s.id
 and sc.data_mode = s.data_mode
join teacher_counts tc
  on tc.school_id = s.id
 and tc.data_mode = s.data_mode
left join attendance_counts ac
  on ac.school_id = s.id
 and ac.data_mode = s.data_mode
left join textbook_stock ts
  on ts.school_id = s.id
 and ts.data_mode = s.data_mode
where s.operational_status = 'active';

create or replace view public.mv_dropout_risk_features
with (security_invoker = true)
as
with attendance_base as (
  select
    a.student_id,
    a.data_mode,
    count(*) filter (
      where a.event_date >= current_date - 30
        and a.event_date <= current_date
        and a.status <> 'excused'
    ) as events_30d,
    count(*) filter (
      where a.event_date >= current_date - 30
        and a.event_date <= current_date
        and a.status in ('present', 'late')
    ) as attended_30d,
    count(*) filter (
      where a.event_date >= current_date - 60
        and a.event_date <= current_date
        and a.status <> 'excused'
    ) as events_60d,
    count(*) filter (
      where a.event_date >= current_date - 60
        and a.event_date <= current_date
        and a.status in ('present', 'late')
    ) as attended_60d,
    count(*) filter (
      where a.event_date >= current_date - 90
        and a.event_date <= current_date
        and a.status <> 'excused'
    ) as events_90d,
    count(*) filter (
      where a.event_date >= current_date - 90
        and a.event_date <= current_date
        and a.status in ('present', 'late')
    ) as attended_90d,
    count(*) filter (where a.status = 'absent')::integer as total_absences_all_time,
    count(*) filter (
      where a.event_date >= current_date - 90
        and a.event_date <= current_date
    )::integer as attendance_records_90d
  from public.attendance_events a
  group by a.student_id, a.data_mode
),
last_attended as (
  select
    a.student_id,
    a.data_mode,
    max(a.event_date) filter (where a.status <> 'absent') as last_non_absent_date
  from public.attendance_events a
  group by a.student_id, a.data_mode
),
absence_streaks as (
  select
    a.student_id,
    a.data_mode,
    count(*) filter (
      where a.status = 'absent'
        and (la.last_non_absent_date is null or a.event_date > la.last_non_absent_date)
    )::integer as consecutive_absences
  from public.attendance_events a
  left join last_attended la
    on la.student_id = a.student_id
   and la.data_mode = a.data_mode
  group by a.student_id, a.data_mode
),
ranked_outcomes as (
  select
    o.student_id,
    o.data_mode,
    o.score,
    o.is_absent,
    dense_rank() over (
      partition by o.student_id, o.data_mode
      order by o.term_id desc
    ) as term_rank
  from public.academic_outcome_events o
),
outcome_summary as (
  select
    o.student_id,
    o.data_mode,
    avg(o.score) filter (where o.term_rank = 1) as avg_score_current_term,
    avg(o.score) filter (where o.term_rank = 2) as avg_score_prev_term,
    (
      avg(o.score) filter (where o.term_rank = 1)
      - avg(o.score) filter (where o.term_rank = 2)
    ) as score_trend,
    count(*) filter (
      where o.term_rank = 1 and o.score is not null and o.score < 50
    )::integer as failing_subjects_count,
    count(*) filter (
      where o.term_rank = 1 and o.is_absent
    )::double precision / nullif(count(*) filter (where o.term_rank = 1), 0)
      as exam_absence_rate
  from ranked_outcomes o
  group by o.student_id, o.data_mode
)
select
  st.id as student_id,
  st.school_id,
  st.data_mode,
  st.gender,
  st.grade_level,
  st.distance_to_school_km,
  s.has_electricity,
  s.has_water,
  ab.attended_30d::double precision / nullif(ab.events_30d, 0) as attendance_rate_30d,
  ab.attended_60d::double precision / nullif(ab.events_60d, 0) as attendance_rate_60d,
  ab.attended_90d::double precision / nullif(ab.events_90d, 0) as attendance_rate_90d,
  coalesce(ast.consecutive_absences, 0) as consecutive_absences,
  coalesce(ab.total_absences_all_time, 0) as total_absences_all_time,
  coalesce(ab.attendance_records_90d, 0) as attendance_records_90d,
  os.avg_score_current_term,
  os.avg_score_prev_term,
  os.score_trend,
  coalesce(os.failing_subjects_count, 0) as failing_subjects_count,
  os.exam_absence_rate,
  sf.student_teacher_ratio,
  sf.school_attendance_rate_30d,
  sf.textbook_stock_estimate,
  (
    case when coalesce(ab.events_90d, 0) > 0 then 1 else 0 end
    + case when os.avg_score_current_term is not null then 1 else 0 end
    + case when st.distance_to_school_km is not null then 1 else 0 end
    + case when sf.student_teacher_ratio is not null then 1 else 0 end
    + case when sf.school_attendance_rate_30d is not null then 1 else 0 end
    + case when s.has_electricity is not null then 1 else 0 end
    + case when s.has_water is not null then 1 else 0 end
    + case when sf.textbook_stock_estimate is not null then 1 else 0 end
  )::double precision / 8.0 as feature_completeness
from public.students st
join public.schools s
  on s.id = st.school_id
 and s.data_mode = st.data_mode
left join attendance_base ab
  on ab.student_id = st.id
 and ab.data_mode = st.data_mode
left join absence_streaks ast
  on ast.student_id = st.id
 and ast.data_mode = st.data_mode
left join outcome_summary os
  on os.student_id = st.id
 and os.data_mode = st.data_mode
left join public.mv_school_aggregate_features sf
  on sf.school_id = st.school_id
 and sf.data_mode = st.data_mode
where st.enrollment_status in ('enrolled', 'transferred_in');

grant select on public.mv_school_aggregate_features to authenticated, service_role;
grant select on public.mv_dropout_risk_features to authenticated, service_role;

notify pgrst, 'reload schema';