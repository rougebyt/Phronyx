import { describe, expect, it } from 'vitest'
import {
  ALL_CAPABILITIES,
  DEFAULT_ROLE_CAPABILITIES,
  computeCapabilityOverrides,
  resolveEffectiveCapabilities,
  validateCreatorCapabilityDelegation,
} from './capabilities'

describe('dynamic role capabilities & downward delegation guardrails', () => {
  it('gives analyst and auditor read-only analytics/governance capabilities by default', () => {
    const analyst = resolveEffectiveCapabilities({ role: 'analyst' })
    expect(analyst).toContain('analytics:view')
    expect(analyst).toContain('ai:view')
    expect(analyst).toContain('reports:export')
    expect(analyst).not.toContain('students:write')
    expect(analyst).not.toContain('governance:decide')
    expect(analyst).not.toContain('users:manage')

    const auditor = resolveEffectiveCapabilities({ role: 'auditor' })
    expect(auditor).toContain('governance:view')
    expect(auditor).toContain('reports:export')
    expect(auditor).not.toContain('governance:decide')
    expect(auditor).not.toContain('students:write')
  })

  it('applies organization policy templates with per-user grant and revoke overrides', () => {
    const orgTeacherTemplate = [...DEFAULT_ROLE_CAPABILITIES.teacher, 'ai:view']
    const customizedTeacher = resolveEffectiveCapabilities({
      role: 'teacher',
      orgTemplateCapabilities: orgTeacherTemplate,
      grants: ['students:write'],
      revokes: ['academics:write'],
    })

    expect(customizedTeacher).toContain('ai:view')
    expect(customizedTeacher).toContain('students:write')
    expect(customizedTeacher).toContain('attendance:record')
    expect(customizedTeacher).not.toContain('academics:write')
  })

  it('computes clean grant/revoke diffs against active role templates', () => {
    const { grants, revokes } = computeCapabilityOverrides({
      role: 'auditor',
      desiredCapabilities: ['schools:view', 'governance:view', 'governance:decide', 'reports:export'],
    })

    expect(grants).toEqual(['governance:decide'])
    expect(revokes).toContain('students:view')
    expect(revokes).toContain('analytics:view')
  })

  it('prevents creators from granting capabilities they do not hold', () => {
    const creatorCaps = resolveEffectiveCapabilities({ role: 'institution_admin' })
    const escalatedTeacher = resolveEffectiveCapabilities({
      role: 'teacher',
      grants: ['governance:decide'],
    })

    const check = validateCreatorCapabilityDelegation({
      creatorRole: 'institution_admin',
      creatorCapabilities: creatorCaps,
      targetRole: 'teacher',
      targetEffectiveCapabilities: escalatedTeacher,
    })

    expect(check.ok).toBe(false)

    const allowed = validateCreatorCapabilityDelegation({
      creatorRole: 'super_admin',
      creatorCapabilities: ALL_CAPABILITIES,
      targetRole: 'teacher',
      targetEffectiveCapabilities: escalatedTeacher,
    })
    expect(allowed.ok).toBe(true)
  })
})
