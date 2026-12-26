<script lang="ts">
import AlbumGallery from "@kinex/theme/feature-albums/AlbumGallery.svelte";
import PasswordGate from "./PasswordGate.svelte";
import { parseProtectedPayload } from "../core-utils/password-protection.ts";
import type { AlbumLayout, AlbumPhoto } from "@kinex/theme/core-types/album.ts";
import type { ProtectedPayload } from "@kinex/theme/core-types/protectedContent.ts";

let {
	payload,
	scope,
	hint = "",
	layout = "masonry" as AlbumLayout,
	columns = 3,
}: {
	payload: ProtectedPayload;
	scope: string;
	hint?: string;
	layout?: AlbumLayout;
	columns?: 2 | 3 | 4;
} = $props();

let photos = $state<AlbumPhoto[] | null>(null);
let parseError = $state(false);

function unlock(content: string) {
	try {
		const parsed: unknown = JSON.parse(content);
		if (!Array.isArray(parsed)) throw new Error("Invalid protected album data");
		photos = parsed as AlbumPhoto[];
		parseError = false;
	} catch {
		photos = null;
		parseError = true;
	}
}
</script>

{#if photos}
	<AlbumGallery {photos} {layout} {columns} />
{:else if parseError}
	<PasswordGate {payload} {scope} {hint} onunlocked={unlock} />
{:else}
	<PasswordGate {payload} {scope} {hint} onunlocked={unlock} />
{/if}
