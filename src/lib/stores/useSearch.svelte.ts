import type { PasswordEntry } from "$lib/types";
import { filterPasswordEntries } from "$lib/vault";
import { settings } from "./useSettings.svelte";

/**
 * Basic search looks at titles and tags. Extended search looks at all fields:
 * the vault is then decrypted while there is a filter, and only the ids of the
 * matching entries are kept.
 * Must be called while a component initializes.
 */
export function useSearch(
    getFilter: () => string,
    getItems: () => PasswordEntry[],
    findMatchingIds: (filter: string) => Promise<Set<string>>,
) {
    let matchingIds = $state.raw<Set<string> | null>(null);

    $effect(() => {
        const filter = getFilter();
        getItems(); // search again when the entries change
        if (!filter || !settings.extendedSearch) {
            matchingIds = null;
            return;
        }
        let outdated = false;
        findMatchingIds(filter)
            .then((ids) => {
                if (!outdated) matchingIds = ids;
            })
            .catch((e) => {
                console.error("Search failed", e);
                if (!outdated) matchingIds = null;
            });
        return () => {
            outdated = true;
        };
    });

    return {
        /** Extended search behaves as basic search until the first answer, or on failure. */
        apply(items: PasswordEntry[]): PasswordEntry[] {
            const filter = getFilter();
            if (!filter || !settings.extendedSearch || !matchingIds) {
                return filterPasswordEntries(items, filter, false);
            }
            return items.filter((item) => matchingIds!.has(item.id));
        },
    };
}
