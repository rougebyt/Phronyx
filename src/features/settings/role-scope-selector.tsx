'use client'

import { useMemo } from 'react'
import { SchoolCombobox } from '@/components/shared/school-combobox'
import { collectDescendantUnitIds, type UnitOptionWithPath } from '@/lib/hierarchy/tree'
import type { UserRole } from '@/types'

export interface ManagedSchoolOption {
  id: string
  name: string
  unit_id: string
  organization_id: string | null
}

interface RoleScopeSelectorProps {
  role: UserRole
  callerRole: UserRole
  callerUnitId: string | null
  organizations: Array<{ id: string; name: string }>
  units: UnitOptionWithPath[]
  schools: ManagedSchoolOption[]
  orgId: string
  unitId: string
  schoolId: string
  onChange: (next: { orgId: string; unitId: string; schoolId: string }) => void
}

export function RoleScopeSelector({
  role,
  callerRole,
  callerUnitId,
  organizations,
  units,
  schools,
  orgId,
  unitId,
  schoolId,
  onChange,
}: RoleScopeSelectorProps) {
  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units])
  const schoolById = useMemo(() => new Map(schools.map((s) => [s.id, s])), [schools])

  const effectiveOrgId = useMemo(() => {
    if (role === 'super_admin') return ''
    if (orgId) return orgId
    if (organizations.length === 1) return organizations[0]!.id
    return ''
  }, [role, orgId, organizations])

  const availableUnits = useMemo(() => {
    let list =
      callerRole === 'unit_admin' && role === 'unit_admin' && callerUnitId
        ? units.filter((u) => u.id !== callerUnitId)
        : units
    if (effectiveOrgId) {
      list = list.filter((u) => u.organization_id === effectiveOrgId)
    }
    return list
  }, [units, callerRole, role, callerUnitId, effectiveOrgId])

  const effectiveUnitId = useMemo(() => {
    if (role === 'super_admin' || role === 'organization_admin') return ''
    if (unitId && availableUnits.some((u) => u.id === unitId)) return unitId
    return ''
  }, [role, unitId, availableUnits])

  const availableSchools = useMemo(() => {
    let list = schools
    if (effectiveOrgId) {
      list = list.filter((s) => {
        const schoolOrg = s.organization_id ?? unitById.get(s.unit_id)?.organization_id ?? null
        return schoolOrg === effectiveOrgId
      })
    }
    if (effectiveUnitId) {
      const descendants = collectDescendantUnitIds(units, effectiveUnitId, {
        includeRoot: true,
      })
      list = list.filter((s) => descendants.has(s.unit_id))
    }
    return list
  }, [schools, units, unitById, effectiveOrgId, effectiveUnitId])

  const effectiveSchoolId = useMemo(() => {
    if (role === 'super_admin' || role === 'organization_admin' || role === 'unit_admin') {
      return ''
    }
    if (schoolId && availableSchools.some((s) => s.id === schoolId)) return schoolId
    return ''
  }, [role, schoolId, availableSchools])

  const selectedSchool = effectiveSchoolId ? schoolById.get(effectiveSchoolId) ?? null : null
  const selectedUnitPath =
    (selectedSchool ? unitById.get(selectedSchool.unit_id)?.path : null) ??
    (effectiveUnitId ? unitById.get(effectiveUnitId)?.path : null)

  function handleOrgChange(nextOrgId: string) {
    const nextUnits = units.filter((u) => !nextOrgId || u.organization_id === nextOrgId)
    const keepUnit = unitId && nextUnits.some((u) => u.id === unitId) ? unitId : ''
    const nextSchool =
      schoolId &&
      schools.some((s) => {
        if (s.id !== schoolId) return false
        const sOrg = s.organization_id ?? unitById.get(s.unit_id)?.organization_id
        return !nextOrgId || sOrg === nextOrgId
      })
        ? schoolId
        : ''
    onChange({ orgId: nextOrgId, unitId: keepUnit, schoolId: nextSchool })
  }

  function handleUnitChange(nextUnitId: string) {
    const unitOrg = nextUnitId ? unitById.get(nextUnitId)?.organization_id ?? effectiveOrgId : effectiveOrgId
    let nextSchool = schoolId
    if (nextUnitId && nextSchool) {
      const descendants = collectDescendantUnitIds(units, nextUnitId, { includeRoot: true })
      const sch = schoolById.get(nextSchool)
      if (!sch || !descendants.has(sch.unit_id)) {
        nextSchool = ''
      }
    }
    onChange({ orgId: unitOrg, unitId: nextUnitId, schoolId: nextSchool })
  }

  function handleSchoolChange(nextSchoolId: string) {
    if (!nextSchoolId) {
      onChange({ orgId: effectiveOrgId, unitId: effectiveUnitId, schoolId: '' })
      return
    }
    const sch = schoolById.get(nextSchoolId)
    if (!sch) {
      onChange({ orgId: effectiveOrgId, unitId: effectiveUnitId, schoolId: nextSchoolId })
      return
    }
    const schoolUnit = unitById.get(sch.unit_id)
    const derivedOrg = sch.organization_id ?? schoolUnit?.organization_id ?? effectiveOrgId

    // Keep chosen ancestor unit if it already contains the school; otherwise auto-select the school's unit
    let nextUnit = sch.unit_id
    if (effectiveUnitId) {
      const descendants = collectDescendantUnitIds(units, effectiveUnitId, { includeRoot: true })
      if (descendants.has(sch.unit_id)) {
        nextUnit = effectiveUnitId
      }
    }
    onChange({ orgId: derivedOrg, unitId: nextUnit, schoolId: nextSchoolId })
  }

  const isSchoolRole = role === 'institution_admin' || role === 'teacher'
  const showOrg = role !== 'super_admin'
  const showUnit = role !== 'super_admin' && role !== 'organization_admin'
  const showSchool = isSchoolRole || role === 'analyst' || role === 'auditor'

  return (
    <div className="space-y-3">
      {/* Always submit consistent resolved IDs */}
      <input type="hidden" name="organization_id" value={effectiveOrgId} />
      <input type="hidden" name="unit_id" value={effectiveUnitId} />
      <input type="hidden" name="school_id" value={effectiveSchoolId} />

      {role === 'super_admin' ? (
        <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 px-3.5 py-2.5 text-xs text-blue-300">
          Global scope — Super Administrators have full access across all organizations, hierarchy units, and schools.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {showOrg && (
            <label className={`block space-y-1.5 ${!showUnit ? 'sm:col-span-2' : ''}`}>
              <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">
                Organization {role === 'organization_admin' ? '*' : ''}
              </span>
              <select
                value={effectiveOrgId}
                onChange={(e) => handleOrgChange(e.target.value)}
                required={role === 'organization_admin'}
                className="w-full bg-[#161e2e] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
              >
                <option value="" className="bg-[#0d1117] text-slate-300">
                  {role === 'organization_admin' ? 'Select organization...' : 'All / Optional'}
                </option>
                {organizations.map((o) => (
                  <option key={o.id} value={o.id} className="bg-[#0d1117] text-white">
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {showUnit && (
            <label className="block space-y-1.5">
              <span className="text-slate-400 text-xs font-medium uppercase tracking-wider">
                {isSchoolRole ? 'Filter by Unit (Optional)' : 'Hierarchy Unit'}{' '}
                {role === 'unit_admin' ? '*' : ''}
              </span>
              <select
                value={effectiveUnitId}
                onChange={(e) => handleUnitChange(e.target.value)}
                required={role === 'unit_admin'}
                className="w-full bg-[#161e2e] border border-white/10 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500/50"
              >
                <option value="" className="bg-[#0d1117] text-slate-300">
                  {role === 'unit_admin' ? 'Select hierarchy unit...' : 'All / Auto from school'}
                </option>
                {availableUnits.map((u) => (
                  <option key={u.id} value={u.id} className="bg-[#0d1117] text-white">
                    {u.path}
                  </option>
                ))}
              </select>
            </label>
          )}

          {showSchool && (
            <div className="sm:col-span-2 space-y-1.5">
              <span className="block text-slate-400 text-xs font-medium uppercase tracking-wider">
                School {isSchoolRole ? '*' : '(Optional)'}
              </span>
              <SchoolCombobox
                schools={availableSchools}
                name=""
                value={effectiveSchoolId}
                onChange={handleSchoolChange}
                placeholder={isSchoolRole ? 'Search & select school...' : 'Optional — leave empty for unit/org scope'}
                emptyLabel={isSchoolRole ? 'Clear selection' : 'No specific school (Unit/Org-wide)'}
              />
              {selectedUnitPath && (
                <p className="text-[11px] text-slate-500 truncate">
                  Assigned unit: <span className="text-slate-300">{selectedUnitPath}</span>
                </p>
              )}
              {availableSchools.length === 0 && (
                <p className="text-[11px] text-amber-400">
                  No active schools found in the selected hierarchy filter. Clear the unit/organization filter to see all schools.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
