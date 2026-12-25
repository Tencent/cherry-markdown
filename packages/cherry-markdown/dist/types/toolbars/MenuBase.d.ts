/**
 * @typedef {import('../Editor').default} Editor
 */
/**
 * @typedef {Partial<import('../Cherry').default> & {$currentMenuOptions?:import('../../../types/menus').CustomMenuConfig}} MenuBaseConstructorParams
 */
/**
 * @class MenuBase
 */
export default class MenuBase {
    /**
     * 根据按钮获取按钮的父元素，这里父元素要绕过toolbar-(left|right)那一层
     * @param {HTMLElement} dom 按钮元素
     * @returns {HTMLElement} 父元素
     */
    static getTargetParentByButton(dom: HTMLElement): HTMLElement;
    /**
     * @param {MenuBaseConstructorParams} $cherry
     */
    constructor($cherry: MenuBaseConstructorParams);
    /**
     * @deprecated
     * @type {MenuBase['fire']}
     */
    _onClick: MenuBase["fire"];
    $cherry: MenuBaseConstructorParams;
    bubbleMenu: boolean;
    subMenu: any;
    $currentMenuOptions: import("../../../types/menus.js").CustomMenuConfig;
    name: string;
    iconName: string;
    /** @type {import('../../../types/menus').MenuIconType} */
    iconType: import("../../../types/menus.js").MenuIconType;
    editor: import("../Editor.js").default;
    locale: {
        bold: string;
        code: string;
        graph: string;
        h1: string;
        h2: string;
        h3: string;
        h4: string;
        h5: string;
        header: string;
        insert: string;
        italic: string;
        list: string;
        quickTable: string;
        quote: string;
        size: string;
        color: string;
        strikethrough: string;
        sub: string;
        sup: string;
        togglePreview: string;
        fullScreen: string;
        image: string;
        audio: string;
        video: string;
        link: string;
        hr: string;
        br: string;
        toc: string;
        pdf: string;
        word: string;
        table: string;
        'line-table': string;
        'bar-table': string;
        'radar-table': string;
        'map-table': string;
        lineTable: string;
        barTable: string;
        radarTable: string;
        mapTable: string;
        heatmapTable: string;
        sankeyTable: string;
        pieTable: string;
        proTable: string;
        formula: string;
        insertFormula: string;
        insertFlow: string;
        insertSeq: string;
        insertState: string;
        insertClass: string;
        insertPie: string;
        scatterTable: string;
        insertGantt: string;
        checklist: string;
        ol: string;
        ul: string;
        undo: string;
        redo: string;
        previewClose: string;
        codeTheme: string;
        switchModel: string;
        switchPreview: string;
        switchEdit: string;
        classicBr: string;
        normalBr: string;
        settings: string;
        mobilePreview: string;
        copy: string;
        export: string;
        underline: string;
        pinyin: string;
        file: string;
        pastePlain: string;
        pasteMarkdown: string;
        hide: string;
        exportToPdf: string;
        exportScreenshot: string;
        exportMarkdownFile: string;
        exportHTMLFile: string;
        exportWordFile: string;
        theme: string;
        panel: string;
        detail: string;
        timeline: string;
        timelineTitle: string;
        timelineDefaultContent: string;
        timelineStatusDone: string;
        timelineStatusDoing: string;
        timelineStatusTodo: string;
        timelineStatusMilestone: string;
        timelineStatusError: string;
        heading1: string;
        heading2: string;
        heading3: string;
        complement: string;
        summary: string;
        justify: string;
        justifyLeft: string;
        justifyCenter: string;
        justifyRight: string;
        align: string;
        alignLeft: string;
        alignCenter: string;
        alignRight: string;
        alignJustify: string;
        align2Col: string;
        alignCols: string;
        alignTabs: string;
        alignFloatLeft: string;
        alignFloatRight: string;
        publish: string;
        colorPickerText: string;
        colorPickerBackground: string;
        colorPickerClear: string;
        colorPickerRecentColors: string;
        colorPickerPresetColors: string;
        small: string;
        medium: string;
        large: string;
        superLarge: string;
        detailDefaultContent: string;
        inlineCode: string;
        codeBlock: string;
        inlineMath: string;
        mathBlock: string;
        shortcutKeySetting: string;
        editShortcutKeyConfigTip: string;
        editingShortcutKeyConfigTip: string;
        staticShortcutTip: string;
        disabledShortcutTip: string;
        cursorPosition: string;
        wordCount: string;
        wordCountP: string;
        wordCountW: string;
        wordCountC: string;
        wordCountL: string;
        wordCountImg: string;
        wordCountCode: string;
        wordCountChinese: string;
        wordCountEnglish: string;
        wordCountNumber: string;
        wordCountSymbol: string;
        deleteColumn: string;
        deleteRow: string;
        addRow: string;
        addCol: string;
        moveRow: string;
        moveCol: string;
        shortcutStaticTitle: string;
        shortcutStatic1: string;
        shortcutStatic2: string;
        shortcutStatic3: string;
        shortcutStatic4: string;
        shortcutStatic5: string;
        shortcutStatic6: string;
        shortcutStatic7: string;
        shortcutStatic8: string;
        shortcutStatic9: string;
        shortcutStatic10: string;
        shortcutStatic11: string;
        shortcutStatic12: string;
        shortcutStatic13: string;
        shortcutStatic14: string;
        shortcutStatic15: string;
        shortcutStatic16: string;
        shortcutStatic17: string;
        shortcutStatic18: string;
        leftMouseButton: string;
        disableShortcut: string;
        enableShortcut: string;
        recoverShortcut: string;
        search: string;
        searchOnly: string;
        autoWrap: string;
        searchFor: string;
        searchClear: string;
        replaceWith: string;
        previousMatch: string;
        nextMatch: string;
        replace: string;
        replaceAll: string;
        selectAllMatches: string;
        regExpSearch: string;
        caseSensitiveSearch: string;
        wholeWordSearch: string;
        matchesFoundText: string;
        toggleReplace: string;
        close: string;
        border: string;
        shadow: string;
        radius: string;
        customShortcut: string;
        staticShortcut: string;
        edit: string;
        save: string;
        cancel: string;
        saveAsImage: string;
        mapChartLoading: string;
        mapChartLoadingTip: string;
        mapChartError: string;
        mapChartErrorTip: string;
        mapChartRetry: string;
        chartRenderError: string;
        chartLibraryNotLoadedTip: string;
        radarData: string;
        scatterData: string;
        pieData: string;
        heatmapData: string;
        mapData: string;
        maxValue: string;
        minValue: string;
        high: string;
        low: string;
        mermaidSource: string;
        mermaidPreview: string;
    } | {
        bold: string;
        code: string;
        graph: string;
        h1: string;
        h2: string;
        h3: string;
        h4: string;
        h5: string;
        header: string;
        insert: string;
        italic: string;
        list: string;
        quickTable: string;
        quote: string;
        size: string;
        color: string;
        strikethrough: string;
        sub: string;
        sup: string;
        togglePreview: string;
        fullScreen: string;
        image: string;
        audio: string;
        video: string;
        link: string;
        hr: string;
        br: string;
        toc: string;
        pdf: string;
        word: string;
        table: string;
        'line-table': string;
        'bar-table': string;
        'radar-table': string;
        'map-table': string;
        lineTable: string;
        barTable: string;
        radarTable: string;
        mapTable: string;
        heatmapTable: string;
        sankeyTable: string;
        pieTable: string;
        proTable: string;
        formula: string;
        insertFormula: string;
        insertFlow: string;
        insertSeq: string;
        insertState: string;
        insertClass: string;
        insertPie: string;
        scatterTable: string;
        insertGantt: string;
        checklist: string;
        ol: string;
        ul: string;
        undo: string;
        redo: string;
        previewClose: string;
        codeTheme: string;
        switchModel: string;
        switchPreview: string;
        switchEdit: string;
        classicBr: string;
        normalBr: string;
        settings: string;
        mobilePreview: string;
        copy: string;
        file: string;
        theme: string;
        export: string;
        underline: string;
        pinyin: string;
        pastePlain: string;
        pasteMarkdown: string;
        hide: string;
        exportToPdf: string;
        exportScreenshot: string;
        exportMarkdownFile: string;
        exportHTMLFile: string;
        exportWordFile: string;
        heading1: string;
        heading2: string;
        heading3: string;
        panel: string;
        detail: string;
        timeline: string;
        timelineTitle: string;
        timelineDefaultContent: string;
        timelineStatusDone: string;
        timelineStatusDoing: string;
        timelineStatusTodo: string;
        timelineStatusMilestone: string;
        timelineStatusError: string;
        complement: string;
        summary: string;
        justify: string;
        justifyLeft: string;
        justifyCenter: string;
        justifyRight: string;
        align: string;
        alignLeft: string;
        alignCenter: string;
        alignRight: string;
        alignJustify: string;
        align2Col: string;
        alignCols: string;
        alignTabs: string;
        alignFloatLeft: string;
        alignFloatRight: string;
        publish: string;
        colorPickerText: string;
        colorPickerBackground: string;
        colorPickerClear: string;
        colorPickerRecentColors: string;
        colorPickerPresetColors: string;
        small: string;
        medium: string;
        large: string;
        superLarge: string;
        detailDefaultContent: string;
        inlineCode: string;
        codeBlock: string;
        inlineMath: string;
        mathBlock: string;
        shortcutKeySetting: string;
        editShortcutKeyConfigTip: string;
        editingShortcutKeyConfigTip: string;
        staticShortcutTip: string;
        disabledShortcutTip: string;
        cursorPosition: string;
        wordCount: string;
        wordCountP: string;
        wordCountW: string;
        wordCountC: string;
        wordCountL: string;
        wordCountImg: string;
        wordCountCode: string;
        wordCountChinese: string;
        wordCountEnglish: string;
        wordCountNumber: string;
        wordCountSymbol: string;
        deleteColumn: string;
        deleteRow: string;
        addRow: string;
        addCol: string;
        moveRow: string;
        moveCol: string;
        shortcutStaticTitle: string;
        shortcutStatic1: string;
        shortcutStatic2: string;
        shortcutStatic3: string;
        shortcutStatic4: string;
        shortcutStatic5: string;
        shortcutStatic6: string;
        shortcutStatic7: string;
        shortcutStatic8: string;
        shortcutStatic9: string;
        shortcutStatic10: string;
        shortcutStatic11: string;
        shortcutStatic12: string;
        shortcutStatic13: string;
        shortcutStatic14: string;
        shortcutStatic15: string;
        shortcutStatic16: string;
        shortcutStatic17: string;
        shortcutStatic18: string;
        leftMouseButton: string;
        disableShortcut: string;
        enableShortcut: string;
        recoverShortcut: string;
        search: string;
        searchOnly: string;
        autoWrap: string;
        searchFor: string;
        searchClear: string;
        replaceWith: string;
        previousMatch: string;
        nextMatch: string;
        replace: string;
        replaceAll: string;
        selectAllMatches: string;
        regExpSearch: string;
        caseSensitiveSearch: string;
        wholeWordSearch: string;
        matchesFoundText: string;
        toggleReplace: string;
        close: string;
        border: string;
        shadow: string;
        radius: string;
        customShortcut: string;
        staticShortcut: string;
        edit: string;
        save: string;
        cancel: string;
        saveAsImage: string;
        mapChartLoading: string;
        mapChartLoadingTip: string;
        mapChartError: string;
        mapChartErrorTip: string;
        mapChartRetry: string;
        chartRenderError: string;
        chartLibraryNotLoadedTip: string;
        radarData: string;
        scatterData: string;
        pieData: string;
        heatmapData: string;
        mapData: string;
        maxValue: string;
        minValue: string;
        high: string;
        low: string;
        mermaidSource: string;
        mermaidPreview: string;
    } | {
        bold: string;
        code: string;
        graph: string;
        h1: string;
        h2: string;
        h3: string;
        h4: string;
        h5: string;
        header: string;
        insert: string;
        italic: string;
        list: string;
        quickTable: string;
        quote: string;
        size: string;
        color: string;
        strikethrough: string;
        sub: string;
        sup: string;
        togglePreview: string;
        fullScreen: string;
        image: string;
        audio: string;
        video: string;
        link: string;
        hr: string;
        br: string;
        toc: string;
        pdf: string;
        word: string;
        table: string;
        'line-table': string;
        'bar-table': string;
        'radar-table': string;
        'map-table': string;
        lineTable: string;
        barTable: string;
        radarTable: string;
        mapTable: string;
        heatmapTable: string;
        sankeyTable: string;
        pieTable: string;
        proTable: string;
        formula: string;
        insertFormula: string;
        insertFlow: string;
        insertSeq: string;
        insertState: string;
        insertClass: string;
        insertPie: string;
        scatterTable: string;
        insertGantt: string;
        checklist: string;
        ol: string;
        ul: string;
        undo: string;
        redo: string;
        previewClose: string;
        codeTheme: string;
        switchModel: string;
        switchPreview: string;
        switchEdit: string;
        classicBr: string;
        normalBr: string;
        settings: string;
        mobilePreview: string;
        copy: string;
        file: string;
        theme: string;
        export: string;
        underline: string;
        pinyin: string;
        pastePlain: string;
        pasteMarkdown: string;
        hide: string;
        exportToPdf: string;
        exportScreenshot: string;
        exportMarkdownFile: string;
        exportHTMLFile: string;
        exportWordFile: string;
        panel: string;
        detail: string;
        timeline: string;
        timelineTitle: string;
        timelineDefaultContent: string;
        timelineStatusDone: string;
        timelineStatusDoing: string;
        timelineStatusTodo: string;
        timelineStatusMilestone: string;
        timelineStatusError: string;
        heading1: string;
        heading2: string;
        heading3: string;
        complement: string;
        summary: string;
        justify: string;
        justifyLeft: string;
        justifyCenter: string;
        justifyRight: string;
        align: string;
        alignLeft: string;
        alignCenter: string;
        alignRight: string;
        alignJustify: string;
        align2Col: string;
        alignCols: string;
        alignTabs: string;
        alignFloatLeft: string;
        alignFloatRight: string;
        publish: string;
        colorPickerText: string;
        colorPickerBackground: string;
        colorPickerClear: string;
        colorPickerRecentColors: string;
        colorPickerPresetColors: string;
        small: string;
        medium: string;
        large: string;
        superLarge: string;
        detailDefaultContent: string;
        inlineCode: string;
        codeBlock: string;
        inlineMath: string;
        mathBlock: string;
        shortcutKeySetting: string;
        editShortcutKeyConfigTip: string;
        editingShortcutKeyConfigTip: string;
        staticShortcutTip: string;
        disabledShortcutTip: string;
        cursorPosition: string;
        wordCount: string;
        wordCountP: string;
        wordCountW: string;
        wordCountC: string;
        wordCountL: string;
        wordCountImg: string;
        wordCountCode: string;
        wordCountChinese: string;
        wordCountEnglish: string;
        wordCountNumber: string;
        wordCountSymbol: string;
        deleteColumn: string;
        deleteRow: string;
        addRow: string;
        addCol: string;
        moveRow: string;
        moveCol: string;
        shortcutStaticTitle: string;
        shortcutStatic1: string;
        shortcutStatic2: string;
        shortcutStatic3: string;
        shortcutStatic4: string;
        shortcutStatic5: string;
        shortcutStatic6: string;
        shortcutStatic7: string;
        shortcutStatic8: string;
        shortcutStatic9: string;
        shortcutStatic10: string;
        shortcutStatic11: string;
        shortcutStatic12: string;
        shortcutStatic13: string;
        shortcutStatic14: string;
        shortcutStatic15: string;
        shortcutStatic16: string;
        shortcutStatic17: string;
        shortcutStatic18: string;
        leftMouseButton: string;
        disableShortcut: string;
        enableShortcut: string;
        recoverShortcut: string;
        search: string;
        searchOnly: string;
        autoWrap: string;
        searchFor: string;
        searchClear: string;
        replaceWith: string;
        previousMatch: string;
        nextMatch: string;
        replace: string;
        replaceAll: string;
        selectAllMatches: string;
        regExpSearch: string;
        caseSensitiveSearch: string;
        wholeWordSearch: string;
        matchesFoundText: string;
        toggleReplace: string;
        close: string;
        border: string;
        shadow: string;
        radius: string;
        customShortcut: string;
        staticShortcut: string;
        edit: string;
        save: string;
        cancel: string;
        saveAsImage: string;
        mapChartLoading: string;
        mapChartLoadingTip: string;
        mapChartError: string;
        mapChartErrorTip: string;
        mapChartRetry: string;
        chartRenderError: string;
        chartLibraryNotLoadedTip: string;
        radarData: string;
        scatterData: string;
        pieData: string;
        heatmapData: string;
        mapData: string;
        maxValue: string;
        minValue: string;
        high: string;
        low: string;
        mermaidSource: string;
        mermaidPreview: string;
    } | {
        bold: string;
        code: string;
        graph: string;
        h1: string;
        h2: string;
        h3: string;
        h4: string;
        h5: string;
        header: string;
        insert: string;
        italic: string;
        list: string;
        quickTable: string;
        quote: string;
        size: string;
        color: string;
        strikethrough: string;
        sub: string;
        sup: string;
        togglePreview: string;
        fullScreen: string;
        image: string;
        audio: string;
        video: string;
        link: string;
        hr: string;
        br: string;
        toc: string;
        pdf: string;
        word: string;
        table: string;
        'line-table': string;
        'bar-table': string;
        'radar-table': string;
        'map-table': string;
        lineTable: string;
        barTable: string;
        radarTable: string;
        mapTable: string;
        heatmapTable: string;
        sankeyTable: string;
        pieTable: string;
        proTable: string;
        formula: string;
        insertFormula: string;
        insertFlow: string;
        insertSeq: string;
        insertState: string;
        insertClass: string;
        insertPie: string;
        scatterTable: string;
        insertGantt: string;
        checklist: string;
        ol: string;
        ul: string;
        undo: string;
        redo: string;
        previewClose: string;
        codeTheme: string;
        switchModel: string;
        switchPreview: string;
        switchEdit: string;
        classicBr: string;
        normalBr: string;
        settings: string;
        mobilePreview: string;
        copy: string;
        export: string;
        underline: string;
        pinyin: string;
        file: string;
        pastePlain: string;
        pasteMarkdown: string;
        hide: string;
        exportToPdf: string;
        exportScreenshot: string;
        exportMarkdownFile: string;
        exportHTMLFile: string;
        exportWordFile: string;
        theme: string;
        heading1: string;
        heading2: string;
        heading3: string;
        panel: string;
        detail: string;
        timeline: string;
        timelineTitle: string;
        timelineDefaultContent: string;
        timelineStatusDone: string;
        timelineStatusDoing: string;
        timelineStatusTodo: string;
        timelineStatusMilestone: string;
        timelineStatusError: string;
        complement: string;
        summary: string;
        justify: string;
        justifyLeft: string;
        justifyCenter: string;
        justifyRight: string;
        align: string;
        alignLeft: string;
        alignCenter: string;
        alignRight: string;
        alignJustify: string;
        align2Col: string;
        alignCols: string;
        alignTabs: string;
        alignFloatLeft: string;
        alignFloatRight: string;
        publish: string;
        colorPickerText: string;
        colorPickerBackground: string;
        colorPickerClear: string;
        colorPickerRecentColors: string;
        colorPickerPresetColors: string;
        small: string;
        medium: string;
        large: string;
        superLarge: string;
        detailDefaultContent: string;
        inlineCode: string;
        codeBlock: string;
        inlineMath: string;
        mathBlock: string;
        shortcutKeySetting: string;
        editShortcutKeyConfigTip: string;
        editingShortcutKeyConfigTip: string;
        staticShortcutTip: string;
        disabledShortcutTip: string;
        cursorPosition: string;
        wordCount: string;
        wordCountP: string;
        wordCountW: string;
        wordCountC: string;
        wordCountL: string;
        wordCountImg: string;
        wordCountCode: string;
        wordCountChinese: string;
        wordCountEnglish: string;
        wordCountNumber: string;
        wordCountSymbol: string;
        deleteColumn: string;
        deleteRow: string;
        addRow: string;
        addCol: string;
        moveRow: string;
        moveCol: string;
        shortcutStaticTitle: string;
        shortcutStatic1: string;
        shortcutStatic2: string;
        shortcutStatic3: string;
        shortcutStatic4: string;
        shortcutStatic5: string;
        shortcutStatic6: string;
        shortcutStatic7: string;
        shortcutStatic8: string;
        shortcutStatic9: string;
        shortcutStatic10: string;
        shortcutStatic11: string;
        shortcutStatic12: string;
        shortcutStatic13: string;
        shortcutStatic14: string;
        shortcutStatic15: string;
        shortcutStatic16: string;
        shortcutStatic17: string;
        shortcutStatic18: string;
        leftMouseButton: string;
        disableShortcut: string;
        enableShortcut: string;
        recoverShortcut: string;
        search: string;
        searchOnly: string;
        autoWrap: string;
        searchFor: string;
        searchClear: string;
        replaceWith: string;
        previousMatch: string;
        nextMatch: string;
        replace: string;
        replaceAll: string;
        selectAllMatches: string;
        regExpSearch: string;
        caseSensitiveSearch: string;
        wholeWordSearch: string;
        matchesFoundText: string;
        toggleReplace: string;
        close: string;
        border: string;
        shadow: string;
        radius: string;
        customShortcut: string;
        staticShortcut: string;
        edit: string;
        save: string;
        cancel: string;
        saveAsImage: string;
        mapChartLoading: string;
        mapChartLoadingTip: string;
        mapChartError: string;
        mapChartErrorTip: string;
        mapChartRetry: string;
        chartRenderError: string;
        chartLibraryNotLoadedTip: string;
        radarData: string;
        scatterData: string;
        pieData: string;
        heatmapData: string;
        mapData: string;
        maxValue: string;
        minValue: string;
        high: string;
        low: string;
        mermaidSource: string;
        mermaidPreview: string;
    };
    dom: HTMLSpanElement;
    updateMarkdown: boolean;
    /** @type {SubMenuConfigItem[]} */
    subMenuConfig: SubMenuConfigItem[];
    noIcon: boolean;
    cacheOnce: boolean;
    /**
     * 子菜单的定位方式
     * @property
     * @type {'absolute' | 'fixed' | 'sidebar'}
     */
    positionModel: "absolute" | "fixed" | "sidebar";
    /**
     * 处理菜单项点击事件
     * @param {MouseEvent | KeyboardEvent | undefined} [event] 点击事件
     * @param {string} [shortKey] 快捷键参数
     * @returns {void}
     */
    fire(event?: MouseEvent | KeyboardEvent | undefined, shortKey?: string): void;
    /**
     * 快捷键map映射
     * @type {HookShortcutKeyMap}
     */
    shortcutKeyMap: HookShortcutKeyMap;
    getSubMenuConfig(): SubMenuConfigItem[];
    /**
     * 设置菜单
     * @param {string} name 菜单名称
     * @param {string} [iconName] 菜单图标名
     */
    setName(name: string, iconName?: string): void;
    /**
     * 设置一个一次性缓存
     * 使用场景：
     *  当需要异步操作是，比如上传视频、选择字体颜色、通过棋盘插入表格等
     * 实现原理：
     *  1、第一次点击按钮时触发fire()方法，触发选择文件、选择颜色、选择棋盘格的操作。此时onClick()不返回任何数据。
     *  2、当异步操作完成后（如提交了文件、选择了颜色等），调用本方法（setCacheOnce）实现缓存，最后调用fire()方法
     *  3、当fire()方法再次调用onClick()方法时，onClick()方法会返回缓存的数据（getAndCleanCacheOnce）
     *
     * 这么设计的原因：
     *  1、可以复用MenuBase的相关方法
     *  2、避免异步操作直接与codemirror交互
     * @param {*} info
     */
    setCacheOnce(info: any): void;
    /**
     * 获取并清除缓存数据
     * @returns {any} 缓存的数据，可以是任意类型（文件信息、DrawIo数据、表格/公式字符串等）
     */
    getAndCleanCacheOnce(): any;
    /**
     * 检查是否有缓存数据
     * @returns {boolean}
     */
    hasCacheOnce(): boolean;
    /**
     * 创建一个IconFont类型的图标
     * @param {string} iconName
     * @param {object} options
     */
    createIconFontIcon(iconName: string, options?: object): HTMLElement;
    /**
     * 创建一个SVG类型的图标
     * @param {import('../../../types/menus').CustomMenuIcon} options
     */
    createSvgIcon(options: import("../../../types/menus.js").CustomMenuIcon): Element;
    /**
     * 创建一个Image类型的图标
     * @param {import('../../../types/menus').CustomMenuIcon} options
     */
    createImageIcon(options: import("../../../types/menus.js").CustomMenuIcon): HTMLImageElement;
    /**
     * 在创建菜单后执行的钩子
     */
    afterInit(btnDom: any): void;
    /**
     * 创建一个一级菜单
     * @param {boolean} asSubMenu 是否以子菜单的形式创建
     */
    createBtn(asSubMenu?: boolean): HTMLSpanElement;
    /**
     * 通过配置创建一个二级菜单
     * @param {SubMenuConfigItem} config 配置
     */
    createSubBtnByConfig(config: SubMenuConfigItem): HTMLSpanElement;
    isSelections: boolean;
    /**
     * 替换选区并智能调整光标位置（CodeMirror 6版本）
     * @param {(string | null)[]} replacements 替换文本数组，null 表示保留该选区
     */
    $replaceSelectionsWithCursor(replacements: (string | null)[]): void;
    /**
     * 获取当前选择区域的range (完全兼容版本)
     */
    $getSelectionRange(): {
        begin: {
            line: number;
            ch: number;
        };
        end: {
            line: number;
            ch: number;
        };
    };
    /**
     * 注册点击事件渲染后的回调函数
     * @param {function} cb
     */
    registerAfterClickCb(cb: Function): void;
    afterClickCb: Function;
    /**
     * 点击事件渲染后的回调函数
     */
    $afterClick(): void;
    /**
     * 选中除了前后语法后的内容
     * @param {String} lessBefore
     * @param {String} lessAfter
     */
    setLessSelection(lessBefore: string, lessAfter: string): void;
    /**
     * 基于当前已选择区域，获取更多的选择区 (CodeMirror 6 现代风格)
     * @param {string} [appendBefore] 选择区前面追加的内容
     * @param {string} [appendAfter] 选择区后面追加的内容
     * @param {function} [cb] 回调函数，如果返回false，则恢复原来的选取
     */
    getMoreSelection(appendBefore?: string, appendAfter?: string, cb?: Function): void;
    /**
     * 获取用户选中的文本内容，如果没有选中文本，则返回光标所在的位置的内容
     * @param {string} selection 当前选中的文本内容
     * @param {string} type  'line': 当没有选择文本时，获取光标所在行的内容； 'word': 当没有选择文本时，获取光标所在单词的内容
     * @param {boolean} focus true；强行选中光标处的内容，否则只获取选中的内容
     * @returns {string}
     */
    getSelection(selection: string, type?: string, focus?: boolean): string;
    /**
     * 反转子菜单点击事件参数顺序
     * @deprecated
     */
    bindSubClick(shortcut: any, selection: any): void;
    onClick(selection: any, shortcut: any, callback: any): any;
    /**
     * 兼容之前的写法，但不支持配置
     */
    get shortcutKeys(): any[];
    /**
     * 更新菜单图标
     * @param {import('../../../types/menus').CustomMenuConfig['icon']} options 图标配置
     */
    updateMenuIcon(options: import("../../../types/menus.js").CustomMenuConfig["icon"]): boolean;
    /**
     * 获取当前菜单的位置
     */
    getMenuPosition(): Pick<DOMRect, "top" | "width" | "height" | "left">;
    hide(): void;
    show(): void;
    /**
     * 绑定子菜单点击事件
     * @param {HTMLDivElement} subMenuDomPanel
     * @returns {number|number[]} 当前激活的子菜单索引或索引数组
     */
    getActiveSubMenuIndex(subMenuDomPanel: HTMLDivElement): number | number[];
}
export type SubMenuConfigItem = {
    /**
     * - 子菜单项名称
     */
    name: string;
    /**
     * - 子菜单项图标名称
     */
    iconName?: string | undefined;
    /**
     * - 子菜单项点击事件
     */
    onclick: (arg0: MouseEvent) => any;
    /**
     * - 子菜单项图标(url)
     */
    icon?: string | undefined;
    /**
     * - 是否禁用后续调用hideAllSubMenu
     */
    disabledHideAllSubMenu?: boolean | undefined;
};
export type HookShortcutKeyMap = Record<string, import("../../../types/cherry.js").ShortcutKeyMapStruct>;
export type Editor = import("../Editor.js").default;
export type MenuBaseConstructorParams = Partial<import("../Cherry.js").default> & {
    $currentMenuOptions?: import("../../../types/menus.js").CustomMenuConfig;
};
