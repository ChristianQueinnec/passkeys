/** The editor fields, as typed. */
export interface EditorValues {
    title: string;
    username: string;
    password: string;
    site: string;
    tags: string;
    notes: string;
    group: string;
}

/**
 * modified: the open editor holds typed text which closing would lose.
 * values: that text, so that a lock can keep it.
 * resume: text to put back into the editor when it reopens.
 */
export const editorDraft = $state({
    modified: false,
    values: null as EditorValues | null,
    resume: null as EditorValues | null,
});
