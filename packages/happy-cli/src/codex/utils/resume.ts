import fs from 'node:fs';
import os from 'node:os';
import { basename, join } from 'node:path';

export type CodexResumeIntent =
    | { mode: 'last' }
    | { mode: 'session'; sessionId: string };

export function extractCodexResumeIntent(args: string[]): {
    args: string[];
    resume?: CodexResumeIntent;
} {
    const cleanedArgs: string[] = [];
    let resume: CodexResumeIntent | undefined;

    for (let index = 0; index < args.length; index += 1) {
        const arg = args[index];

        if (index === 0 && arg === 'resume') {
            const parsed = parseResumeIntentArgs(args, index);
            resume = mergeResumeIntent(resume, parsed.resume);
            index += parsed.consumed - 1;
            continue;
        }

        if (arg === '--resume') {
            const parsed = parseResumeIntentArgs(args, index);
            resume = mergeResumeIntent(resume, parsed.resume);
            index += parsed.consumed - 1;
            continue;
        }

        cleanedArgs.push(arg);
    }

    return { args: cleanedArgs, resume };
}

export function resolveCodexResumeFile(resume?: CodexResumeIntent): string | null {
    if (!resume) {
        return null;
    }

    if (resume.mode === 'last') {
        return findLastCodexResumeFile();
    }

    return findCodexResumeFileBySessionId(resume.sessionId);
}

export function findCodexResumeFileBySessionId(sessionId: string): string | null {
    return listCodexSessionFiles().find((filePath) => matchesSessionId(filePath, sessionId)) ?? null;
}

export function findLastCodexResumeFile(): string | null {
    return listCodexSessionFiles()[0] ?? null;
}

export function getCodexSessionsRoot(): string {
    const codexHomeDir = process.env.CODEX_HOME || join(os.homedir(), '.codex');
    return join(codexHomeDir, 'sessions');
}

function listCodexSessionFiles(): string[] {
    return collectSessionFilesRecursive(getCodexSessionsRoot()).sort((left, right) => {
        return statMtime(right) - statMtime(left);
    });
}

function collectSessionFilesRecursive(dir: string, acc: string[] = []): string[] {
    let entries: fs.Dirent[];

    try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
        return acc;
    }

    for (const entry of entries) {
        const fullPath = join(dir, entry.name);

        if (entry.isDirectory()) {
            collectSessionFilesRecursive(fullPath, acc);
            continue;
        }

        if (entry.isFile() && entry.name.endsWith('.jsonl')) {
            acc.push(fullPath);
        }
    }

    return acc;
}

function statMtime(filePath: string): number {
    try {
        return fs.statSync(filePath).mtimeMs;
    } catch {
        return 0;
    }
}

function matchesSessionId(filePath: string, sessionId: string): boolean {
    const fileName = basename(filePath);
    return fileName === `${sessionId}.jsonl` || fileName.endsWith(`-${sessionId}.jsonl`);
}

function parseResumeIntentArgs(args: string[], index: number): {
    consumed: number;
    resume: CodexResumeIntent;
} {
    const nextArg = args[index + 1];

    if (nextArg === '--last') {
        return {
            consumed: 2,
            resume: { mode: 'last' },
        };
    }

    if (!nextArg || nextArg.startsWith('-')) {
        return {
            consumed: 1,
            resume: { mode: 'last' },
        };
    }

    return {
        consumed: 2,
        resume: { mode: 'session', sessionId: nextArg },
    };
}

function mergeResumeIntent(
    current: CodexResumeIntent | undefined,
    next: CodexResumeIntent,
): CodexResumeIntent {
    if (!current) {
        return next;
    }

    if (current.mode === 'last' && next.mode === 'last') {
        return current;
    }

    if (current.mode === 'session' && next.mode === 'session' && current.sessionId === next.sessionId) {
        return current;
    }

    throw new Error('Specify Codex resume only once.');
}
