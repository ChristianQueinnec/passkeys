export type EasyUnlockPosition = "first" | "last";
export type EasyUnlockLength = 3 | 4;

/** What is asked. It holds no part of the vault password. */
export interface EasyUnlockChallenge {
    position: EasyUnlockPosition;
    length: EasyUnlockLength;
}

/** What is kept to check the answer. */
export interface EasyUnlockCheck {
    salt: Uint8Array;
    hash: string;
}

export const EASY_UNLOCK_WINDOW_MS = 60 * 60 * 1000;

export function createEasyUnlockChallenge(
    password: string,
    random: () => number = Math.random,
): EasyUnlockChallenge | null {
    if (password.length < 3) return null;

    const lengths: EasyUnlockLength[] = password.length >= 4 ? [3, 4] : [3];
    const length = lengths[Math.floor(random() * lengths.length)] ?? 3;
    const position: EasyUnlockPosition = random() < 0.5 ? "first" : "last";

    return { position, length };
}

async function hashAnswer(answer: string, salt: Uint8Array): Promise<string> {
    const bytes = new TextEncoder().encode(answer);
    const salted = new Uint8Array([...salt, ...bytes]);
    const digest = await crypto.subtle.digest("SHA-256", salted);
    bytes.fill(0);
    salted.fill(0);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function createEasyUnlockCheck(
    password: string,
    { position, length }: EasyUnlockChallenge,
): Promise<EasyUnlockCheck> {
    const answer = position === "first" ? password.slice(0, length) : password.slice(-length);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return { salt, hash: await hashAnswer(answer, salt) };
}

/** Only the exact number of requested characters is accepted. */
export async function validateEasyUnlockAnswer(
    challenge: EasyUnlockChallenge,
    check: EasyUnlockCheck,
    answer: string,
): Promise<boolean> {
    return answer.length === challenge.length && (await hashAnswer(answer, check.salt)) === check.hash;
}
