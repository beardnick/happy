import fs from 'node:fs';
import os from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';

import {
    extractCodexResumeIntent,
    findCodexResumeFileBySessionId,
    findLastCodexResumeFile,
    resolveCodexResumeFile,
} from './resume';

describe('extractCodexResumeIntent', () => {
    it('parses --resume without an id as resume last', () => {
        expect(extractCodexResumeIntent(['--resume'])).toEqual({
            args: [],
            resume: { mode: 'last' },
        });
    });

    it('parses --resume with a session id and keeps other flags', () => {
        expect(extractCodexResumeIntent(['--resume', 'session-123', '--started-by', 'daemon'])).toEqual({
            args: ['--started-by', 'daemon'],
            resume: { mode: 'session', sessionId: 'session-123' },
        });
    });

    it('parses codex resume subcommand with --last', () => {
        expect(extractCodexResumeIntent(['resume', '--last', '--started-by', 'terminal'])).toEqual({
            args: ['--started-by', 'terminal'],
            resume: { mode: 'last' },
        });
    });

    it('defaults codex resume subcommand to last session when no id is given', () => {
        expect(extractCodexResumeIntent(['resume'])).toEqual({
            args: [],
            resume: { mode: 'last' },
        });
    });

    it('rejects conflicting resume declarations', () => {
        expect(() => extractCodexResumeIntent(['resume', '--last', '--resume', 'session-123'])).toThrow(
            'Specify Codex resume only once.',
        );
    });
});

describe('codex resume file resolution', () => {
    const originalCodexHome = process.env.CODEX_HOME;

    afterEach(() => {
        if (originalCodexHome === undefined) {
            delete process.env.CODEX_HOME;
        } else {
            process.env.CODEX_HOME = originalCodexHome;
        }
    });

    it('finds the newest session file for --last', () => {
        const codexHome = fs.mkdtempSync(`${os.tmpdir()}/happy-codex-resume-`);
        process.env.CODEX_HOME = codexHome;

        const sessionsDir = `${codexHome}/sessions/project-a`;
        fs.mkdirSync(sessionsDir, { recursive: true });

        const olderFile = `${sessionsDir}/2026-03-10T12-older-session-a.jsonl`;
        const newerFile = `${sessionsDir}/2026-03-11T12-newer-session-b.jsonl`;
        fs.writeFileSync(olderFile, '{}\n', 'utf8');
        fs.writeFileSync(newerFile, '{}\n', 'utf8');
        fs.utimesSync(olderFile, new Date('2026-03-10T12:00:00Z'), new Date('2026-03-10T12:00:00Z'));
        fs.utimesSync(newerFile, new Date('2026-03-11T12:00:00Z'), new Date('2026-03-11T12:00:00Z'));

        expect(findLastCodexResumeFile()).toBe(newerFile);
        expect(resolveCodexResumeFile({ mode: 'last' })).toBe(newerFile);
    });

    it('finds a specific session by trailing codex session id', () => {
        const codexHome = fs.mkdtempSync(`${os.tmpdir()}/happy-codex-resume-`);
        process.env.CODEX_HOME = codexHome;

        const sessionsDir = `${codexHome}/sessions/project-b/nested`;
        fs.mkdirSync(sessionsDir, { recursive: true });

        const target = '123e4567-e89b-12d3-a456-426614174000';
        const filePath = `${sessionsDir}/2026-03-11T12-00-00-${target}.jsonl`;
        fs.writeFileSync(filePath, '{}\n', 'utf8');

        expect(findCodexResumeFileBySessionId(target)).toBe(filePath);
        expect(resolveCodexResumeFile({ mode: 'session', sessionId: target })).toBe(filePath);
    });

    it('returns null when the requested codex session does not exist', () => {
        const codexHome = fs.mkdtempSync(`${os.tmpdir()}/happy-codex-resume-`);
        process.env.CODEX_HOME = codexHome;

        expect(findCodexResumeFileBySessionId('missing-session')).toBeNull();
    });
});
