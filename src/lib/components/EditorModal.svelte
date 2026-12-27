<script lang="ts">
    import Modal from "$lib/components/Modal.svelte";
    import Editor from "$lib/components/Editor.svelte";
    import type { PasswordEntry } from "$lib/types";
    import { i18n } from "$lib/stores/useI18n.svelte";
    import { editorDraft } from "$lib/stores/editorDraft.svelte";

    let {
        isOpen,
        item,
        isCreating,
        onClose,
        onSave,
        getUsernameSuggestions,
    }: {
        isOpen: boolean;
        item: PasswordEntry | null;
        isCreating: boolean;
        onClose: () => void;
        onSave: (item: PasswordEntry) => void;
        getUsernameSuggestions?: (currentId?: string) => Promise<string[]>;
    } = $props();

    // For the close button, Cancel and a click outside the dialog.
    function handleClose() {
        if (editorDraft.modified && !confirm(i18n.t("unsaved.editor_confirm"))) return;
        onClose();
    }
</script>

<Modal
    {isOpen}
    onClose={handleClose}
    title={isCreating ? i18n.t("vault.new_entry") : i18n.t("common.edit")}
>
    {#if item}
        <Editor {item} {onSave} {getUsernameSuggestions} onCancel={handleClose} />
    {/if}
</Modal>
