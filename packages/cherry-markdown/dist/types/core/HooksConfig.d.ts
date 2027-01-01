export default hooksConfig;
/**
 * 引擎各语法的配置
 * 主要决定支持哪些语法，以及各语法的执行顺序
 */
declare const hooksConfig: (typeof CodeBlock | typeof InlineCode | typeof InlineMath | typeof MathBlock | typeof AiFlowAutoClose | typeof HtmlBlock | typeof Br | typeof Table | typeof Toc | typeof Blockquote | typeof Header | typeof Detail | typeof Panel | typeof Paragraph | typeof Emoji | typeof Image | typeof Link | typeof Emphasis | typeof Strikethrough | typeof AutoLink | typeof Suggester | typeof Space)[];
import CodeBlock from './hooks/CodeBlock.js';
import InlineCode from './hooks/InlineCode.js';
import InlineMath from './hooks/InlineMath.js';
import MathBlock from './hooks/MathBlock.js';
import AiFlowAutoClose from './hooks/AiFlowAutoClose.js';
import HtmlBlock from './hooks/HtmlBlock.js';
import Br from './hooks/Br.js';
import Table from './hooks/Table.js';
import Toc from './hooks/Toc.js';
import Blockquote from './hooks/Blockquote.js';
import Header from './hooks/Header.js';
import Detail from './hooks/Detail.js';
import Panel from './hooks/Panel.js';
import Paragraph from './hooks/Paragraph.js';
import Emoji from './hooks/Emoji.js';
import Image from './hooks/Image.js';
import Link from './hooks/Link.js';
import Emphasis from './hooks/Emphasis.js';
import Strikethrough from './hooks/Strikethrough.js';
import AutoLink from './hooks/AutoLink.js';
import Suggester from './hooks/Suggester.js';
import Space from './hooks/Space.js';
