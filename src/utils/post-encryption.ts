export type PostEncryptionData = {
	encrypted?: boolean;
	password?: string | number;
};

/**
 * Resolves the fail-closed encryption contract shared by every post surface.
 * An explicit encrypted flag without a usable password is a configuration error,
 * not permission to publish the post as plaintext.
 */
export function isEncryptedPost(data: PostEncryptionData): boolean {
	const hasPassword =
		data.password !== undefined && String(data.password).trim().length > 0;
	if (data.encrypted && !hasPassword) {
		throw new Error("Encrypted posts require a non-empty password");
	}
	return hasPassword;
}

/** Never derive public metadata from encrypted body text, even for cached renders. */
export function postDescription(
	data: PostEncryptionData & {
		description?: string;
		hideHomeContent?: boolean;
	},
	excerpt: unknown,
	encryptedSummary: string,
): string {
	const encrypted = isEncryptedPost(data);
	if (encrypted && data.hideHomeContent !== false) return encryptedSummary;
	if (data.description?.trim()) return data.description;
	return !encrypted && typeof excerpt === "string" ? excerpt.trim() : "";
}
