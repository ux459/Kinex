import type { ComponentProps } from "svelte";
import { mount } from "svelte";
import MusicSidebarClient from "@kinex/theme/feature-music/MusicSidebarClient.svelte";

type MusicSidebarClientProps = ComponentProps<typeof MusicSidebarClient>;

export function mountMusicClientFixture(
	target: HTMLElement,
	props: MusicSidebarClientProps,
): ReturnType<typeof mount> {
	return mount(MusicSidebarClient, { target, props });
}
