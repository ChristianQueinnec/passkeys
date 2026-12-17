import { describe, it, expect } from 'vitest';
import {
    normalizeGroupPath,
    computeRenamedGroup,
    collectGroupPaths,
} from '../../src/lib/vault';

describe('Group path helpers', () => {
    describe('normalizeGroupPath', () => {
        it('trims segments and removes empty slash segments', () => {
            expect(normalizeGroupPath(' /work / emails / ')).toBe('work/emails');
            expect(normalizeGroupPath('///')).toBe('');
            expect(normalizeGroupPath('   ')).toBe('');
            expect(normalizeGroupPath('Personal')).toBe('Personal');
        });
    });

    describe('computeRenamedGroup', () => {
        it('renames exact group matches and nested subgroups without touching sibling prefixes', () => {
            expect(computeRenamedGroup('Work', 'Work', 'Job')).toBe('Job');
            expect(computeRenamedGroup('Work/Email/Private', 'Work', 'Job')).toBe('Job/Email/Private');
            expect(computeRenamedGroup('Work/Email', 'Work/Email', 'Personal/Mail')).toBe('Personal/Mail');
            expect(computeRenamedGroup('Work2', 'Work', 'Job')).toBe('Work2');
            expect(computeRenamedGroup('Workshop/Tools', 'Work', 'Job')).toBe('Workshop/Tools');
            expect(computeRenamedGroup(undefined, 'Work', 'Job')).toBeUndefined();
        });

        it('normalizes whitespace and slashes before matching and replacing', () => {
            expect(computeRenamedGroup(' Work / Email ', 'Work', ' /Job / ')).toBe('Job/Email');
            expect(computeRenamedGroup('Work', 'Work', '///')).toBe('Work');
        });
    });

    describe('collectGroupPaths', () => {
        it('returns sorted unique group paths including intermediate parent folders', () => {
            const paths = collectGroupPaths([
                { group: 'Work/Email/Private' },
                { group: 'Personal' },
                { group: 'Work/Bank' },
                { group: undefined },
            ]);
            expect(paths).toEqual([
                'Personal',
                'Work',
                'Work/Bank',
                'Work/Email',
                'Work/Email/Private',
            ]);
        });
    });
});
