import { webStore, type KeyValueStore } from "../platform/Storage"
import { buildPhrase, CATALOG_SOURCES, type PhraseSource } from "../rhythm/playbook/catalog"
import { checkSource } from "../rhythm/playbook/source"
import type { PhraseDef } from "../rhythm/playbook/types"

/** Where the internal editor leaves the phrase it wants to hear in Treino (?treino=previa). */
export const PREVIEW_KEY = "perfect90.editor.preview"
export const PREVIEW_ID = "previa-editor"

/**
 * The editor's phrase as a playable phrase, or null. Only with ?treino=previa, and only if it
 * passes the catalog rules. It gets its own id so it never touches the mastery of a catalog phrase.
 */
export function previewPhrase(search = typeof location === "undefined" ? "" : location.search, store: KeyValueStore = webStore): PhraseDef | null {
  if (new URLSearchParams(search).get("treino") !== "previa") return null
  try {
    const src = JSON.parse(store.get(PREVIEW_KEY) ?? "null") as PhraseSource | null
    if (!src || typeof src !== "object") return null
    const others = CATALOG_SOURCES.filter((c) => c.id !== src.id)
    if (checkSource({ ...src, v: undefined }, others).errors.length) return null
    return { ...buildPhrase(src), id: PREVIEW_ID, name: `${src.name} (PRÉVIA)`.slice(0, 28) }
  } catch {
    return null
  }
}
