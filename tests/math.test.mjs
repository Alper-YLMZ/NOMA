import test from "node:test";
import assert from "node:assert/strict";
import {Marked} from "marked";
import {mathExtensions} from "../src/lib/math.js";
const parser=new Marked({extensions:mathExtensions});
test("user complexity example is rendered as inline math",()=>{
 const html=parser.parse(String.raw`- **Complexité** : $O(\log n)$ car la recherche dichotomique divise l’espace par deux.`);
 assert.match(html,/class="katex"/);assert.match(html,/<math/);assert.doesNotMatch(html,/\$O/);
});
test("display math and common LaTeX delimiters are recognized",()=>{
 for(const source of [String.raw`\(F=ma\)`,String.raw`\[E=\frac12kx^2\]`,String.raw`$$E=mc^2$$`])assert.match(parser.parse(source),/class="katex/);
});
test("code remains literal",()=>{
 for(const source of ['`$O(\\log n)$`','```python\nprint("$x^2$")\n```'])assert.doesNotMatch(parser.parse(source),/class="katex/);
});
test("escaped currency and incomplete streaming delimiters remain text",()=>{
 for(const source of [String.raw`Prix : \$10`,String.raw`Voici $O(\log`])assert.doesNotMatch(parser.parse(source),/class="katex/);
});
test("unsafe TeX commands do not produce active links",()=>{
 assert.doesNotMatch(parser.parse(String.raw`$\href{javascript:alert(1)}{X}$`),/href="javascript:/);
 assert.doesNotMatch(parser.parse(String.raw`$\includegraphics{https://example.com/tracker}$`),/<img/);
});
