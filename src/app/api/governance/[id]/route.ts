import { NextResponse, type NextRequest } from 'next/server'
import { getCallerAuthSession } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { getRecommendationById } from '@/features/ai-core/queries'
import { getModelScoreMeta } from '@/features/ai-core/model-meta'

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params
  const session = await getCallerAuthSession()

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { supabase, capabilities } = session

  if (
    !hasCapability(capabilities, 'governance:view') &&
    !hasCapability(capabilities, 'ai:view')
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const reco = await getRecommendationById(id).catch(() => null)
  if (!reco) {
    return NextResponse.json({ error: 'Recommendation not found' }, { status: 404 })
  }

  const mr = reco.model_registry as {
    model_name?: string
    model_version?: string
    algorithm?: string
  } | null
  const modelName = mr?.model_name ?? null
  const scoreMeta = getModelScoreMeta(modelName, reco.score)

  let entity: {
    name: string
    href: string | null
    subtitle: string | null
  } = {
    name: reco.entity_id,
    href: null,
    subtitle: null,
  }

  if (reco.entity_type === 'student') {
    const { data } = await supabase
      .from('students')
      .select('full_name, grade_level, gender, distance_to_school_km')
      .eq('id', reco.entity_id)
      .maybeSingle()
    if (data) {
      entity = {
        name: data.full_name,
        href: `/students/${reco.entity_id}`,
        subtitle: [
          `Grade ${data.grade_level}`,
          data.gender !== 'not_specified' ? data.gender : null,
          data.distance_to_school_km != null
            ? `${data.distance_to_school_km.toFixed(1)} km from school`
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
      }
    }
  } else if (reco.entity_type === 'school') {
    const { data } = await supabase
      .from('schools')
      .select('name, school_type, emis_code')
      .eq('id', reco.entity_id)
      .maybeSingle()
    if (data) {
      entity = {
        name: data.name,
        href: `/schools/${reco.entity_id}`,
        subtitle: [
          data.school_type ? `${data.school_type} school` : null,
          data.emis_code ? `EMIS ${data.emis_code}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
      }
    }
  }

  const { data: decisionLog } = await supabase
    .from('ai_decision_logs')
    .select('decision, justification, override_reason, decided_at, user_profiles(full_name, role)')
    .eq('recommendation_id', id)
    .maybeSingle()

  return NextResponse.json({
    id: reco.id,
    status: reco.status,
    score: reco.score,
    confidence: reco.completeness_at_inference,
    band_low: reco.confidence_band_low,
    band_high: reco.confidence_band_high,
    data_sufficiency_note: reco.data_sufficiency_note,
    generated_at: reco.generated_at,
    shap_drivers: reco.shap_drivers ?? [],
    model_name: modelName,
    model_version: mr?.model_version ?? null,
    algorithm: mr?.algorithm ?? null,
    scoreMeta,
    entity,
    canDecide: hasCapability(capabilities, 'governance:decide'),
    decisionLog: decisionLog ?? null,
  })
}
