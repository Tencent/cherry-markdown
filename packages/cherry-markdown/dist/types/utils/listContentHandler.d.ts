export default class ListHandler {
    /**
     * @param {string} trigger 触发方式
     * @param {HTMLParagraphElement} target 目标dom
     * @param {HTMLDivElement} container bubble容器
     * @param {HTMLDivElement} previewerDom 预览器dom
     * @param {import('../Editor').default} editor 编辑器实例
     */
    constructor(trigger: string, target: HTMLParagraphElement, container: HTMLDivElement, previewerDom: HTMLDivElement, editor: import("../Editor.js").default, options?: {});
    /** @type{HTMLElement} */
    bubbleContainer: HTMLElement;
    regList: RegExp;
    /** @type{Array.<number>} */
    range: Array<number>;
    /** @type{number} */
    position: number;
    input: boolean;
    isCheckbox: boolean;
    trigger: string;
    target: HTMLParagraphElement;
    container: HTMLDivElement;
    previewerDom: HTMLDivElement;
    editor: import("../Editor.js").default;
    insertLineBreak: boolean;
    handleEditablesInputBinded: any;
    handleEditablesUnfocusBinded: any;
    /**
     * 触发事件
     * @param {string} type 事件类型
     * @param {Event} event 事件对象
     */
    emit(type: string, event: Event): void;
    remove(): void;
    setSelection(): void;
    /**
     * 处理contenteditable元素的输入事件
     * @param {InputEvent} event
     */
    handleEditablesInput(event: InputEvent): void;
    /**
     * 处理contenteditable元素的失去焦点事件
     * @param {FocusEvent} event
     */
    handleEditablesUnfocus(event: FocusEvent): void;
    /** @param {string} html */
    toMarkdown(html: string): string;
    /** @param {HTMLParagraphElement} target */
    splitItem(target: HTMLParagraphElement): string[];
    /**
     * @param {InputEvent} event
     */
    handleInsertLineBreak(event: InputEvent): void;
}
