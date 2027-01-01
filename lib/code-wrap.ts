const PLAIN = /^(?:|text|txt|plain|plaintext|ascii|console|output)$/i;
const BOX = /[\u2500-\u259F]/;
/** Columns held apart by spaces, or a line that points at the one above. */
const ALIGNED = /\S {3,}\S|^\s*(?:[|^\\/\u2190-\u2193]|\+-{2,})/;

/** Whether long lines may wrap on a phone. Drawings and aligned columns
 *  lose their meaning when wrapped, so those keep scrolling sideways. */
export function codeWraps(source: string, language: string): boolean {
	const lines = source.split("\n");
	if (lines.filter(line => BOX.test(line)).length > 1) {
		return false;
	}
	return !(PLAIN.test(language) && lines.some(line => ALIGNED.test(line)));
}
