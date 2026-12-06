import { NextResponse, type NextRequest } from 'next/server'
import { getCallerAuthSession } from '@/lib/auth/permissions'
import { hasCapability } from '@/lib/auth/capabilities'
import { DATA_MODE } from '@/config/data-mode'
import { sanitizeSearchTerm } from '@/lib/search-filter'

export async function GET(request: NextRequest) {
  const session = await getCallerAuthSession()

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { supabase, capabilities } = session

  const q = sanitizeSearchTerm(request.nextUrl.searchParams.get('q'))
  if (q.length < 2) {
    return NextResponse.json({
      schools: [],
      students: [],
      teachers: [],
      units: [],
    })
  }

  const pattern = `%${q}%`
  const canViewSchools = hasCapability(capabilities, 'schools:view')
  const canViewStudents = hasCapability(capabilities, 'students:view')
  const canViewTeachers = hasCapability(capabilities, 'teachers:view')
  const canViewUnits =
    hasCapability(capabilities, 'hierarchy:manage') ||
    hasCapability(capabilities, 'users:manage')

  const [schoolsRes, studentsRes, teachersRes, unitsRes] = await Promise.all([
    canViewSchools
      ? supabase
          .from('schools')
          .select('id, name, emis_code, school_type, operational_status')
          .eq('data_mode', DATA_MODE)
          .or(`name.ilike.${pattern},alternate_name.ilike.${pattern},emis_code.ilike.${pattern}`)
          .order('name', { ascending: true })
          .limit(5)
      : Promise.resolve({ data: [] }),
    canViewStudents
      ? supabase
          .from('students')
          .select('id, full_name, grade_level, enrollment_status, schools:school_id(name)')
          .eq('data_mode', DATA_MODE)
          .ilike('full_name', pattern)
          .order('full_name', { ascending: true })
          .limit(5)
      : Promise.resolve({ data: [] }),
    canViewTeachers
      ? supabase
          .from('teachers')
          .select('id, full_name, subject_specialization, schools:assigned_school_id(name)')
          .eq('data_mode', DATA_MODE)
          .eq('is_active', true)
          .or(`full_name.ilike.${pattern},subject_specialization.ilike.${pattern}`)
          .order('full_name', { ascending: true })
          .limit(5)
      : Promise.resolve({ data: [] }),
    canViewUnits
      ? supabase
          .from('organizational_units')
          .select('id, name, code, organizational_levels(label)')
          .eq('is_active', true)
          .or(`name.ilike.${pattern},code.ilike.${pattern}`)
          .order('name', { ascending: true })
          .limit(5)
      : Promise.resolve({ data: [] }),
  ])

  const students = (studentsRes.data ?? []).map((row) => {
    const school = row.schools as { name?: string } | { name?: string }[] | null
    const schoolName = Array.isArray(school) ? school[0]?.name : school?.name
    return {
      id: row.id,
      full_name: row.full_name,
      grade_level: row.grade_level,
      enrollment_status: row.enrollment_status,
      school_name: schoolName ?? null,
    }
  })

  const teachers = (teachersRes.data ?? []).map((row) => {
    const school = row.schools as { name?: string } | { name?: string }[] | null
    const schoolName = Array.isArray(school) ? school[0]?.name : school?.name
    return {
      id: row.id,
      full_name: row.full_name,
      subject_specialization: row.subject_specialization,
      school_name: schoolName ?? null,
    }
  })

  const units = (unitsRes.data ?? []).map((row) => {
    const level = row.organizational_levels as { label?: string } | { label?: string }[] | null
    const levelLabel = Array.isArray(level) ? level[0]?.label : level?.label
    return {
      id: row.id,
      name: row.name,
      code: row.code,
      level_label: levelLabel ?? null,
    }
  })

  return NextResponse.json({
    schools: schoolsRes.data ?? [],
    students,
    teachers,
    units,
  })
}
