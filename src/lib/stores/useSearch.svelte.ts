import type { PasswordEntry } from "$lib/types";
import { filterPasswordEntries } from "$lib/vault";

/**
 * Search over all fields. The vault is decrypted only while there is a filter,
 * and only the ids of the matching entries are kept.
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
        if (!filter) {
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
        /** Until the first answer, or on failure, only the list fields are searched. */
        apply(items: PasswordEntry[]): PasswordEntry[] {
            const filter = getFilter();
            if (!filter || !matchingIds) return filterPasswordEntries(items, filter);
            return items.filter((item) => matchingIds!.has(item.id));
        },
    };
}
