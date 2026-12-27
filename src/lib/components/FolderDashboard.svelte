<script lang="ts">
    import { onMount, untrack } from "svelte";
    import VaultControls from "$lib/components/VaultControls.svelte";
    import VaultModals from "$lib/components/VaultModals.svelte";
    import RenameGroupModal from "$lib/components/RenameGroupModal.svelte";
    import PasswordList from "$lib/components/PasswordList.svelte";
    import ListIcon from "$lib/icons/ListIcon.svelte";
    import { i18n } from "$lib/stores/useI18n.svelte";

    import type { PasswordEntry, FolderNode } from "$lib/types";
    import type { Vault } from "$lib/stores/useVault.svelte";
    import {
        collectGroupPaths,
        normalizeGroupPath,
        sortPasswordEntries,
    } from "$lib/vault";
    import { useSearch } from "$lib/stores/useSearch.svelte";
    import { settings } from "$lib/stores/useSettings.svelte";
    import { toasts } from "$lib/stores/useToasts.svelte";

    let {
        onToggleView,
        vault,
        filter = "",
        onFilterChange,
    }: {
        onToggleView: () => void;
        vault: Vault;
        filter?: string;
        onFilterChange: (value: string) => void;
    } = $props();

    let folderTree = $state<FolderNode>({
        name: i18n.t("vault.root"),
        fullPath: "",

        isOpen: true,
        children: [],
        entries: [],
    });

    let selectedFolder = $state<FolderNode | null>(null);
    let searchScopeSelected = $state(false);
    const search = useSearch(
        () => filter,
        () => vault.items,
        (text) => vault.findMatchingIds(text),
    );
    let displayedEntries = $derived(
        filter
            ? sortPasswordEntries(
                  search.apply(
                      searchScopeSelected ? selectedFolder?.entries || vault.items : vault.items,
                  ),
                  i18n.language,
              )
            : sortPasswordEntries(selectedFolder?.entries || [], i18n.language),
    );
    let dragTargetNode = $state<FolderNode | null>(null);
    let showRenameGroupModal = $state(false);
    let pendingSelectedPath = $state<string | null>(null);
    let existingGroupPaths = $derived(collectGroupPaths(vault.items));

    // Load vault on mount
    onMount(async () => {
        // Assume vault is already loaded or will be loaded by parent
        // Just build tree if items exist
        if (vault.items.length > 0) {
            buildFolderTree();
        }
    });

    // Build folder tree from items
    // Reactive update when items change
    $effect(() => {
        // Access current items to track dependency
        const _ = vault.items;
        untrack(() => {
            buildFolderTree();
        });
    });

    function buildFolderTree() {
        const openPaths = new Set<string>();
        const collectOpen = (node: FolderNode) => {
            if (node.isOpen && node.fullPath) openPaths.add(node.fullPath);
            for (const child of node.children) collectOpen(child);
        };
        collectOpen(folderTree);
        if (pendingSelectedPath) {
            const targetParts = pendingSelectedPath.split("/").filter(Boolean);
            for (let i = 0; i < targetParts.length; i++) {
                openPaths.add(targetParts.slice(0, i + 1).join("/"));
            }
        }

        const root: FolderNode = {
            name: i18n.t("vault.root"),
            fullPath: "",

            isOpen: true,
            children: [],
            entries: [],
        };

        const collator = new Intl.Collator(i18n.language, {
            sensitivity: "base",
            ignorePunctuation: true,
        });
        const sortedItems = [...vault.items].sort((a, b) => {
            const groupA = a.group || "";
            const groupB = b.group || "";
            if (groupA !== groupB) return collator.compare(groupA, groupB);
            return collator.compare(a.title, b.title);
        });

        for (const item of sortedItems) {
            const group = item.group || "";
            if (!group) {
                root.entries.push(item);
                continue;
            }

            const parts = group.split("/").filter((p: string) => p.trim());
            let currentNode = root;

            for (let i = 0; i < parts.length; i++) {
                const part = parts[i];
                const fullPath =
                    currentNode.fullPath +
                    (currentNode.fullPath ? "/" : "") +
                    part;

                let childNode = currentNode.children.find(
                    (c) => c.name === part,
                );
                if (!childNode) {
                    childNode = {
                        name: part,
                        fullPath: fullPath,
                        isOpen: openPaths.has(fullPath),
                        children: [],
                        entries: [],
                    };
                    currentNode.children.push(childNode);
                }

                if (i === parts.length - 1) {
                    childNode.entries.push(item);
                }

                currentNode = childNode;
            }
        }

        folderTree = root;

        // Restore selection or default to root
        const targetPath = pendingSelectedPath ?? selectedFolder?.fullPath ?? "";
        pendingSelectedPath = null;
        if (!targetPath) {
            selectedFolder = root;
        } else {
            const findNode = (
                node: FolderNode,
                path: string,
            ): FolderNode | null => {
                if (node.fullPath === path) return node;
                for (const child of node.children) {
                    const found = findNode(child, path);
                    if (found) return found;
                }
                return null;
            };
            selectedFolder = findNode(root, targetPath) ?? root;
        }
    }

    async function handleRenameGroup(newPath: string) {
        if (!selectedFolder?.fullPath) return;
        const oldPath = selectedFolder.fullPath;
        const normalizedTarget = normalizeGroupPath(newPath);
        if (!normalizedTarget || normalizedTarget === oldPath) {
            showRenameGroupModal = false;
            return;
        }
        pendingSelectedPath = normalizedTarget;
        const updated = await vault.renameGroup(oldPath, normalizedTarget);
        if (updated > 0) {
            toasts.success(
                i18n.t("vault.rename_group_success", {
                    newName: normalizedTarget,
                }),
            );
        } else {
            pendingSelectedPath = null;
        }
        showRenameGroupModal = false;
    }

    function toggleFolder(node: FolderNode) {
        node.isOpen = !node.isOpen;
        selectedFolder = node;
        searchScopeSelected = true;
        if (filter) {
            toasts.warning(
                i18n.t("vault.folder_search_scope", {
                    folder: node.fullPath || i18n.t("vault.root"),
                }),
            );
        }
        // displayedEntries is derived now
        folderTree = folderTree;
    }

    // Override startCreate to include folder
    function startCreateInFolder() {
        vault.startCreate({
            group: selectedFolder?.fullPath || "",
        });
    }

    // Drag and Drop Logic
    function handleDragStart(item: PasswordEntry, e: DragEvent) {
        if (e.dataTransfer) {
            e.dataTransfer.setData("text/plain", item.id);
            e.dataTransfer.effectAllowed = "move";
        }
    }

    function handleDragOver(e: DragEvent) {
        e.preventDefault();
        if (e.dataTransfer) {
            e.dataTransfer.dropEffect = "move";
        }
    }

    function handleDragEnter(node: FolderNode) {
        dragTargetNode = node;
    }

    function handleDragLeave(node: FolderNode) {
        // Only clear if we're actually leaving the node (this is tricky with child elements)
        // Simplification: we might rely on dragEnter of other nodes or drop to clear
        // Ideally we check if relatedTarget is within the node
    }

    async function handleDrop(e: DragEvent, targetNode: FolderNode) {
        e.preventDefault();
        dragTargetNode = null;
        const id = e.dataTransfer?.getData("text/plain");
        if (!id) return;

        const item = vault.items.find((i: PasswordEntry) => i.id === id);
        if (item) {
            const newGroup = targetNode.fullPath || undefined;
            // Only update if group is different
            if (item.group !== newGroup) {
                await vault.handleSave({
                    ...item,
                    group: newGroup,
                });
            }
        }
    }
    // Recursive count of all entries in a folder and its subfolders
    function countAllEntries(node: FolderNode): number {
        if (!node || !node.entries) return 0;
        let count = node.entries.length;
        if (node.children) {
            for (const child of node.children) {
                count += countAllEntries(child);
            }
        }
        return count;
    }
</script>

{#snippet listIconSnippet()}
    <ListIcon />
{/snippet}

<div class="folder-dashboard" data-testid="folder-view">
    <div class="sidebar">
        <VaultControls
            {onToggleView}
            viewIcon={listIconSnippet}
            viewLabel={i18n.t("vault.view.list")}
            onNewEntry={startCreateInFolder}
            onSave={vault.saveVault}
            onHistory={vault.openHistory}
            isDirty={vault.isDirty}
            offlineMode={vault.offlineMode}
            newerVersionAvailable={vault.newerVersionAvailable}
            lastSavedDate={vault.lastSavedDate}
            onSynchronize={vault.synchronizeVault}
        />

        <div class="main-content">
            <div class="folder-pane">
                <div class="filter-container">
                    <input
                        type="text"
                        placeholder={i18n.t(
                    settings.extendedSearch ? "vault.filter_placeholder_extended" : "vault.filter_placeholder",
                )}
                        value={filter}
                        oninput={(event) =>
                            onFilterChange((event.currentTarget as HTMLInputElement).value)}
                        data-testid="filter-input"
                    />
                    {#if filter}
                        <button
                            class="reset-filter"
                            onclick={() => onFilterChange("")}
                            data-testid="reset-filter"
                            title={i18n.t("vault.filter_reset")}
                        >
                            ×
                        </button>
                    {/if}
                </div>
                <h3>{i18n.t("vault.folders")}</h3>

                <div class="folder-tree">
                    {#snippet renderFolder(node: FolderNode, level: number)}
                        <div
                            class="folder-item"
                            class:selected={selectedFolder === node}
                            style="padding-left: {level * 1.5}rem"
                        >
                            <button
                                class="folder-button"
                                class:drag-over={dragTargetNode === node}
                                onclick={() => toggleFolder(node)}
                                ondragover={handleDragOver}
                                ondragenter={() => handleDragEnter(node)}
                                ondrop={(e) => handleDrop(e, node)}
                                data-testid="folder"
                            >
                                <span class="folder-icon">
                                    {#if node.children.length > 0}
                                        {#if node.isOpen}
                                            📂
                                        {:else}
                                            📁
                                        {/if}
                                    {:else}
                                        📄
                                    {/if}
                                </span>
                                <span class="folder-name">{node.name}</span>
                                <span class="entry-count"
                                    >{i18n.t("vault.entry_count", { count: countAllEntries(node).toString() })}</span
                                >
                            </button>
                        </div>
                        {#if node.isOpen}
                            {#each node.children as child}
                                {@render renderFolder(child, level + 1)}
                            {/each}
                        {/if}
                    {/snippet}

                    {@render renderFolder(folderTree, 0)}
                </div>
            </div>

            <div class="entries-pane">
                <div class="entries-header">
                    <h3 data-testid="current-folder">
                        {selectedFolder
                            ? selectedFolder.fullPath || i18n.t("vault.root")
                            : i18n.t("vault.entries")}
                    </h3>
                    {#if selectedFolder && selectedFolder.fullPath}
                        <button
                            type="button"
                            class="secondary rename-group-btn"
                            onclick={() => (showRenameGroupModal = true)}
                            data-testid="rename-group-btn"
                        >
                            {i18n.t("vault.rename_group")}
                        </button>
                    {/if}
                </div>

                <PasswordList
                    items={displayedEntries}
                    onSelect={vault.selectItem}
                    onCopyUsername={(item) =>
                        vault.copyToClipboard(item.id, "username")}
                    onCopyPassword={(item) =>
                        vault.copyToClipboard(item.id, "password")}
                    onOpenSite={(item) => vault.openSite(item.id)}
                    onDragStart={handleDragStart}
                />
            </div>
        </div>
    </div>

    <VaultModals
        selectedItem={vault.selectedItem}
        editingItem={vault.editingItem}
        isCreating={vault.isCreating}
        showHistoryModal={vault.showHistoryModal}
        historyFiles={vault.historyFiles}
        onCloseModals={vault.closeModals}
        onEdit={vault.startEdit}
        onDelete={vault.handleDelete}
        onSave={vault.handleSave}
        onDeleteHistory={vault.deleteHistoryItem}
        onDownloadHistory={vault.downloadHistoryItem}
        onCopy={vault.copyTextToClipboard}
        getUsernameSuggestions={vault.getUsernameSuggestions}
    />

    <RenameGroupModal
        isOpen={showRenameGroupModal}
        groupPath={selectedFolder?.fullPath || ""}
        existingGroups={existingGroupPaths}
        onClose={() => (showRenameGroupModal = false)}
        onRename={handleRenameGroup}
    />
</div>

<style>
    .folder-dashboard {
        display: flex;
        height: 100%;
    }
    .sidebar {
        width: 100%;
        max-width: 700px;
        border-right: 1px solid #ccc;
        display: flex;
        flex-direction: column;
        margin: 0 auto;
    }

    .main-content {
        display: grid;
        overflow: hidden;
        grid-template-columns: 1fr 2fr;
    }

    .folder-pane {
        width: 300px;
        border-right: 1px solid #ccc;
        overflow-y: auto;
        padding: 1rem;
        background: #f8f9fa;
    }

    .folder-pane h3 {
        margin: 0 0 1rem 0;
        font-size: 1.1rem;
        color: #333;
    }

    .entries-pane {
        overflow-y: auto;
        padding: 1rem;
    }

    .entries-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        margin-bottom: 1rem;
    }

    .entries-header h3 {
        margin: 0;
        font-size: 1.1rem;
        color: #333;
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .rename-group-btn {
        flex-shrink: 0;
        font-size: 0.85rem;
        padding: 0.35rem 0.65rem;
    }

    .folder-tree {
        display: flex;
        flex-direction: column;
    }

    .folder-item {
        margin-bottom: 0.25rem;
    }

    .folder-item.selected {
        background: #e3f2fd;
        border-radius: 4px;
    }

    .folder-button {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        width: 100%;
        padding: 0.5rem;
        background: none;
        border: none;
        text-align: left;
        cursor: pointer;
        border-radius: 4px;
        transition: background 0.2s;
        box-shadow: none;
    }

    .folder-button:hover {
        background: #e2e8f0;
        box-shadow: none;
    }

    .folder-button.drag-over {
        background: #cce5ff;
        outline: 2px dashed #007bff;
        outline-offset: -2px;
    }

    /* Prevent child elements from firing drag events */
    .folder-button > * {
        pointer-events: none;
    }

    .folder-icon {
        font-size: 1.2rem;
        line-height: 1;
    }

    .folder-name {
        flex: 1;
        font-weight: 500;
        color: #333;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .entry-count {
        font-size: 0.85rem;
        color: #666;
        font-weight: normal;
    }

    .filter-container {
        position: relative;
        display: flex;
        align-items: center;
        margin-bottom: 1rem;
    }

    .filter-container input {
        width: 100%;
        padding: 0.5rem;
        padding-right: 2rem;
        border: 1px solid #ddd;
        border-radius: 4px;
        font-size: 0.9rem;
    }

    .reset-filter {
        position: absolute;
        right: 0.25rem;
        background: none;
        border: none;
        color: #666;
        font-size: 1.25rem;
        cursor: pointer;
        padding: 0.25rem 0.5rem;
        line-height: 1;
        box-shadow: none;
        transition: color 0.2s;
    }

    .reset-filter:hover {
        color: #007bff;
        background: none;
        box-shadow: none;
    }
</style>
