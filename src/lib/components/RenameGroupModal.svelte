<script lang="ts">
    import { tick } from "svelte";
    import Modal from "$lib/components/Modal.svelte";
    import { i18n } from "$lib/stores/useI18n.svelte";
    import { normalizeGroupPath } from "$lib/vault";

    let {
        isOpen,
        groupPath,
        existingGroups = [],
        onClose,
        onRename,
    }: {
        isOpen: boolean;
        groupPath: string;
        existingGroups?: string[];
        onClose: () => void;
        onRename: (newPath: string) => Promise<void> | void;
    } = $props();

    let newName = $state("");
    let error = $state("");
    let isSubmitting = $state(false);
    let wasOpen = false;
    let inputEl = $state<HTMLInputElement | null>(null);

    let normalizedCurrent = $derived(normalizeGroupPath(groupPath));
    let normalizedTarget = $derived(normalizeGroupPath(newName));
    let willMerge = $derived(
        !!normalizedTarget &&
            normalizedTarget !== normalizedCurrent &&
            existingGroups.includes(normalizedTarget),
    );
    let describedBy = $derived(
        [
            willMerge ? "rename-group-merge-note" : "",
            error ? "rename-group-error" : "",
        ]
            .filter(Boolean)
            .join(" ") || undefined,
    );

    $effect(() => {
        if (isOpen && !wasOpen) {
            newName = groupPath;
            error = "";
            tick().then(() => inputEl?.focus());
        }
        wasOpen = isOpen;
    });

    async function handleSubmit(e: SubmitEvent) {
        e.preventDefault();
        if (isSubmitting) return;

        if (!normalizedTarget) {
            error = i18n.t("vault.rename_group_empty");
            inputEl?.focus();
            return;
        }
        if (normalizedTarget === normalizedCurrent) {
            error = i18n.t("vault.rename_group_unchanged");
            inputEl?.focus();
            return;
        }

        isSubmitting = true;
        try {
            await onRename(normalizedTarget);
            onClose();
        } finally {
            isSubmitting = false;
        }
    }
</script>

<Modal {isOpen} {onClose} title={i18n.t("vault.rename_group_title")}>
    <form class="rename-form" onsubmit={handleSubmit} novalidate>
        <div class="current-group">
            <span class="field-label">{i18n.t("vault.rename_group_current")}</span>
            <code data-testid="rename-group-current">{groupPath}</code>
        </div>

        <div class="field">
            <label for="rename-group-input">{i18n.t("vault.rename_group_new")}</label>
            <input
                bind:this={inputEl}
                id="rename-group-input"
                name="newGroupName"
                type="text"
                bind:value={newName}
                oninput={() => {
                    if (error) error = "";
                }}
                placeholder={i18n.t("vault.rename_group_placeholder")}
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                aria-invalid={error ? "true" : undefined}
                aria-describedby={describedBy}
                data-testid="rename-group-input"
            />
        </div>

        {#if willMerge}
            <p
                id="rename-group-merge-note"
                class="warning"
                role="status"
                data-testid="rename-group-merge-warning"
            >
                {i18n.t("vault.rename_group_merge_warning")}
            </p>
        {/if}

        {#if error}
            <p
                id="rename-group-error"
                class="error"
                role="alert"
                data-testid="rename-group-error"
            >
                {error}
            </p>
        {/if}

        <div class="actions">
            <button
                class="secondary"
                type="button"
                onclick={onClose}
                data-testid="rename-group-cancel"
            >
                {i18n.t("common.cancel")}
            </button>
            <button
                type="submit"
                disabled={isSubmitting}
                data-testid="rename-group-save"
            >
                {i18n.t("common.save")}
            </button>
        </div>
    </form>
</Modal>

<style>
    .rename-form {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .current-group {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }

    .field-label,
    label {
        font-weight: bold;
    }

    code {
        background: #f3f4f6;
        padding: 0.35rem 0.5rem;
        border-radius: 4px;
        word-break: break-word;
    }

    input {
        font: inherit;
        font-size: max(1rem, 1em);
        padding: 0.5rem;
        border: 1px solid #767676;
        border-radius: 4px;
        width: 100%;
        box-sizing: border-box;
    }

    input:focus-visible {
        outline: 2px solid #0b57d0;
        outline-offset: 2px;
    }

    .warning {
        background: #fff3cd;
        color: #856404;
        padding: 0.5rem;
        border-radius: 4px;
        border: 1px solid #ffeeba;
        margin: 0;
        line-height: 1.4;
    }

    .error {
        color: #dc3545;
        margin: 0;
    }

    .actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 0.5rem;
    }
</style>
