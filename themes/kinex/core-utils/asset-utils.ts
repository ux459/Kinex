import path from "node:path";
import { getProjectImageLoader } from "./project-images.ts";

const imageFiles = import.meta.glob<ImageMetadata>(
	["/assets/**/*.{png,jpg,jpeg,webp,avif,svg,gif}", "/content/**/*.{png,jpg,jpeg,webp,avif,svg,gif}", "/kinex/**/*.{png,jpg,jpeg,webp,avif,svg,gif}"],
	{ import: "default" },
);

function getLocalImageLoader(src: string, basePath = "") {
	const normalizedPath = `/${path
		.normalize(path.join(basePath, src))
		.replace(/\\/g, "/")
		.replace(/^(\.\.\/)+/, "")
		.replace(/^\.?\//, "")}`;
	return imageFiles[normalizedPath] ?? getProjectImageLoader(src, basePath);
}

export async function resolveImageAsset(
	src: string,
	basePath = "",
): Promise<ImageMetadata | string> {
	if (!src) return src;
	const isLocal = !(
		src.startsWith("/") ||
		src.startsWith("http") ||
		src.startsWith("https") ||
		src.startsWith("data:")
	);
	if (!isLocal) return src;
	const file = getLocalImageLoader(src, basePath);
	return file ? file() : src;
}

/**
 * 把本地相对资源路径解析为构建产物 URL。
 * 基于 import.meta.glob 静态收集（需放在 util 层，glob 覆盖项目根的 assets/content/kinex），
 * 公开路径（/…）与远程（http/data:）原样返回；文件缺失时回退原路径。
 */
export async function resolveAsset(
	src: string,
	basePath = "",
): Promise<string> {
	if (!src) return src;
	const isLocal = !(
		src.startsWith("/") ||
		src.startsWith("http") ||
		src.startsWith("https") ||
		src.startsWith("data:")
	);
	if (!isLocal) return src;
	const resolved = await resolveImageAsset(src, basePath);
	return typeof resolved === "string" ? resolved : resolved.src;
}
