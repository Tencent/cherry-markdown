/** @typedef {import('../../types/cherry').CherryOptions} CherryOptions */
/** @typedef {import('../../types/editor').CM6Adapter} CM6AdapterType */
export default class Cherry extends CherryStatic {
    /**
     * @protected
     */
    protected static initialized: boolean;
    /**
     * @readonly
     */
    static readonly config: {
        /** @type {CherryOptions} */
        defaults: CherryOptions;
    };
    /**
     * @param {CherryOptions} options
     */
    constructor(options: CherryOptions);
    defaultToolbar: false | (string | number | {
        [x: string]: (string | number)[];
        [x: number]: (string | number)[];
    })[];
    /**
     * @property
     * @type {CherryOptions}
     */
    options: CherryOptions;
    storageFloatPreviewerWrapData: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    locales: {
        zh_CN: {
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
        };
        en_US: {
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
        };
        ru_RU: {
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
        };
    };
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
    };
    status: {
        toolbar: string;
        previewer: string;
        editor: string;
    };
    /**
     * @property
     * @type {string} 实例ID
     */
    instanceId: string;
    lastMarkdownText: string;
    $event: Event;
    /**
     * @type {import('./Engine').default}
     */
    engine: import("./Engine.js").default;
    /**
     * 初始化工具栏、编辑区、预览区等
     * @private
     */
    private init;
    noMountEl: boolean;
    cherryDom: HTMLElement;
    nameSpace: string;
    wrapperDom: HTMLDivElement;
    autoScrollByHashTimer: number;
    /**
     * 记忆页面的滚动高度，在cherry初始化后恢复到这个高度
     */
    storeDocumentScroll(): void;
    needRestoreDocumentScroll: boolean;
    documentElementScrollTop: number;
    documentElementScrollLeft: number;
    /**
     * 在cherry初始化后恢复到这个高度
     */
    restoreDocumentScroll(): void;
    destroy(): void;
    isDestroyed: boolean;
    /** @private */
    private formattedEventHandlers;
    on(eventName: any, callback: any): void;
    off(eventName: any, callback: any): void;
    createToc(): void;
    toc: boolean | Toc;
    /**
     * 滚动到hash位置，实际上就是通过修改location.hash来触发hashChange事件，剩下的就交给浏览器了
     */
    scrollByHash(): void;
    $t(str: any): any;
    addLocale(key: any, value: any): void;
    addLocales(locales: any): void;
    getLocales(): {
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
    };
    /**
     * 切换编辑模式
     * @param {'edit&preview'|'editOnly'|'previewOnly'} [model=edit&preview] 模式类型
     * 一般纯预览模式和纯编辑模式适合在屏幕较小的终端使用，比如手机移动端
     */
    switchModel(model?: "edit&preview" | "editOnly" | "previewOnly", showToolbar?: boolean): void;
    /**
     * 获取实例id
     * @returns {string}
     * @public
     */
    public getInstanceId(): string;
    /**
     * 获取编辑器状态
     * @returns  {Object}
     */
    getStatus(): any;
    /**
     * 获取编辑区内的markdown源码内容
     * @returns markdown源码内容
     */
    getValue(): string;
    /**
     * 获取编辑区内的markdown源码内容
     * @returns {string} markdown源码内容
     */
    getMarkdown(): string;
    /**
     * 获取CodeMirror 实例
     * @returns { import('@codemirror/view').EditorView } CodeMirror 6 适配器实例
     */
    getCodeMirror(): import("@codemirror/view").EditorView;
    /**
     * 获取预览区内的html内容
     * @param {boolean} [wrapTheme=true] 是否在外层包裹主题class
     * @returns {string} html内容
     */
    getHtml(wrapTheme?: boolean): string;
    /**
     * 获取Previewer 预览实例
     * @returns {Previewer} Previewer 预览实例
     */
    getPreviewer(): Previewer;
    /**
     * @typedef {{
     *  level: number;
     * id: string;
     * text: string;
     * isInBlockquote: boolean;
     * }[]} HeaderList
     * 获取目录，目录由head1~6组成
     * @returns {HeaderList} 标题head数组
     */
    getToc(): {
        level: number;
        id: string;
        text: string;
        isInBlockquote: boolean;
    }[];
    /**
     * 覆盖编辑区的内容
     * @param {string} content markdown内容
     * @param {boolean} [keepCursor=false] 是否保持光标位置
     *
     * 协作场景说明：
     *  - keepCursor 为 true 时，底层会基于 fast-diff 计算最小变更集，并由 CodeMirror 6
     *    的 ChangeSet 机制自动映射当前光标/选区位置。
     */
    setValue(content: string, keepCursor?: boolean): void;
    /**
     * 在光标处或者指定行+偏移量插入内容
     * @param {string} content 被插入的文本
     * @param {boolean} [isSelect=false] 是否选中刚插入的内容
     * @param {[number, number]|false} [anchor=false] [x,y] 代表x+1行，y+1字符偏移量，默认false 会从光标处插入
     * @param {boolean} [focus=true] 保持编辑器处于focus状态
     */
    insert(content: string, isSelect?: boolean, anchor?: [number, number] | false, focus?: boolean): void;
    /**
     * 在光标处或者指定行+偏移量插入内容
     * @param {string} content 被插入的文本
     * @param {boolean} [isSelect=false] 是否选中刚插入的内容
     * @param {[number, number]|false} [anchor=false] [x,y] 代表x+1行，y+1字符偏移量，默认false 会从光标处插入
     * @param {boolean} [focus=true] 保持编辑器处于focus状态
     * @returns
     */
    insertValue(content: string, isSelect?: boolean, anchor?: [number, number] | false, focus?: boolean): void;
    /**
     * 强制重新渲染预览区域
     * @param {boolean} [clearEngineCache=false] 是否清理engine的缓存
     */
    refreshPreviewer(clearEngineCache?: boolean): void;
    /**
     * 清理engine的缓存
     */
    clearEngineCache(): void;
    /**
     * 清空undo/redo栈
     */
    clearUndoRedo(): void;
    /**
     * 覆盖编辑区的内容
     * @param {string} content markdown内容
     * @param {boolean} [keepCursor=false] 是否保持光标位置
     */
    setMarkdown(content: string, keepCursor?: boolean): void;
    /**
     * 获取 Front Matter（文档顶部 `---` 包裹的元数据块）
     *
     * 支持两种常见格式：
     *   1. JSON 格式：
     *      ---
     *      { "title": "cherry", "tags": ["md","tool"] }
     *      ---
     *   2. 简单 key:value 多行格式（优先推荐，可读性更好）：
     *      ---
     *      title: cherry
     *      author: tencent
     *      ---
     *
     * @returns {Record<string, any>} 解析后的对象；无 front-matter 或解析失败时返回 `{}`
     */
    getFrontMatter(): Record<string, any>;
    /**
     * 设置 Front Matter（文档顶部 `---` 包裹的元数据块）
     *
     * 行为规则：
     *  - 原文档已有 front-matter：替换为新的内容
     *  - 原文档没有 front-matter：在文档开头插入
     *  - data 为 `{}` 或空字符串：移除已存在的 front-matter
     *  - data 为字符串：直接作为 front-matter 内容（不做额外转义），由调用方自行保证格式合法
     *
     * @param {Record<string, any>|string} data 元数据对象或 front-matter 内容字符串
     * @param {{ keepCursor?: boolean, merge?: boolean }} [options]
     *        keepCursor：覆盖内容后是否尝试保持光标位置，默认 false
     *        merge：是否与现有 front-matter 合并（仅当 data 为对象时生效），默认 false
     * @returns {Record<string, any>} 实际写入的 front-matter 对象（merge 后结果）
     */
    setFrontMatter(data: Record<string, any> | string, options?: {
        keepCursor?: boolean;
        merge?: boolean;
    }): Record<string, any>;
    /**
     * @private
     * @returns
     */
    private createWrapper;
    getCodeWrap(): string;
    setCodeWrap(codeWrap: any): void;
    /**
     * @private
     * @returns {Toolbar}
     */
    private createToolbar;
    toolbarContainer: HTMLDivElement;
    toolbar: Toolbar;
    /** @returns {boolean} 是否应隐藏顶部工具栏 */
    shouldHideToolbar(): boolean;
    /**
     * 动态重置工具栏配置
     * @public
     * @param {'toolbar'|'toolbarRight'|'sidebar'|'bubble'|'float'} [type] 修改工具栏的类型
     * @param {Array} [toolbar] 要重置的对应工具栏配置
     * @returns {Boolean}
     */
    public resetToolbar(type?: "toolbar" | "toolbarRight" | "sidebar" | "bubble" | "float", toolbar?: any[]): boolean;
    /**
     * @private
     * @returns {Toolbar}
     */
    private createToolbarRight;
    toolbarRight: ToolbarRight;
    /**
     * @private
     * @returns
     */
    private createSidebar;
    sidebarDom: HTMLDivElement;
    sidebar: Sidebar;
    createHiddenToolbar(): void;
    hiddenToolbar: HiddenToolbar;
    /**
     * @private
     * @returns
     */
    private createFloatMenu;
    toolbarFloatContainer: HTMLDivElement;
    floatMenu: FloatMenu;
    /**
     * @private
     * @returns
     */
    private createBubble;
    toolbarBubbleContainer: HTMLDivElement;
    bubble: Bubble;
    /**
     * @private
     * @returns {import('./Editor').default}
     */
    private createEditor;
    editor: Editor;
    /**
     * @private
     * @returns {import('./Previewer').default}
     */
    private createPreviewer;
    previewer: Previewer;
    clearFloatPreviewer(): void;
    handleFloatPreviewerMouseDown: (evt: any) => void;
    floatPreviewerInitOffsetX: any;
    floatPreviewerInitOffsetY: any;
    handleFloatPreviewerMouseMove: (evt: any) => void;
    handleFloatPreviewerMouseUp: (evt: any) => void;
    createFloatPreviewerListener(): void;
    removeFloatPreviewerListener(): void;
    createFloatPreviewer(): void;
    floatPreviewerHeaderDom: HTMLDivElement;
    floatPreviewerWrapDom: HTMLDivElement;
    pageWidth: number;
    pageHeight: number;
    /**
     * @private
     * @param {import('@codemirror/view').EditorView | Object} editorView
     */
    private initText;
    /**
     * @private
     * @param {Event} evt
     * @param {import('@codemirror/view').EditorView} editorView
     */
    /**
     * 编辑器内容变更时触发,更新预览区内容
     * @private
     * @param {Event} evt - 编辑事件对象(未使用)
     * @param {import('@codemirror/view').EditorView | Object} editorView - 编辑器实例
     */
    private editText;
    timer: number;
    /**
     * @private
     * @param {any} cb
     */
    private onChange;
    /**
     * @private
     * @param {KeyboardEvent} evt
     */
    private fireShortcutKey;
    /**
     * 导出预览区域内容
     * @public
     * @param {'pdf' | 'img' | 'markdown' | 'html'} [type='pdf']
     * 'pdf'：导出成pdf文件; 'img'：导出成png图片; 'markdown'：导出成markdown文件; 'html'：导出成html文件;
     * @param {string} [fileName] 导出文件名(默认为当前第一行内容|'cherry-export')
     */
    public export(type?: "pdf" | "img" | "markdown" | "html", fileName?: string): void;
    /**
     * 获取第一行文本
     * @param {string} defaultText 默认文本
     * @returns {string} 第一行文本
     */
    getFirstLineText(defaultText?: string): string;
    /**
     * 修改主题
     * @param {string} theme option.themeSettings.themeList 里的className
     */
    setTheme(theme?: string): void;
    /**
     * 修改代码块主题
     * @param {string} theme option.themeSettings.codeBlockTheme
     */
    setCodeBlockTheme(theme?: string): void;
    /**
     * 修改书写风格
     * @param {string} writingStyle normal 普通 | typewriter 打字机 | focus 专注
     */
    setWritingStyle(writingStyle: string): void;
    /**
     * 禁用/启用编辑器
     * 开启禁用后：
     *   - 编辑器切换为只读，禁止一切修改文档的操作
     *   - 在编辑区上覆盖一个蒙层，展示 tips 文案，阻止鼠标交互
     *   - tips 默认通过 sticky 停留在视窗中央；鼠标进入蒙层时 tips 跟随鼠标移动
     * @public
     * @param {boolean} isDisable 是否禁用编辑器
     * @param {string} [tips=''] 禁用时显示在蒙层上的提示文案
     * @returns {void}
     */
    public setDisable(isDisable: boolean, tips?: string): void;
    disableMaskDom: any;
    /**
     * 绑定禁用蒙层的鼠标跟随行为
     * - mouseenter：切换到跟随模式
     * - mousemove：通过 CSS 变量更新 tips 位置（用 rAF 节流，避免抖动）
     * - mouseleave：回到 sticky 居中模式
     * @private
     * @param {HTMLElement} maskDom 蒙层容器
     * @param {HTMLElement} tipsDom tips 元素
     */
    private bindDisableMaskFollow;
    /**
     * 修改语言
     * @param {string} locale
     * @returns {boolean} false: 修改失败，因为没有对应的语言；true: 修改成功
     */
    setLocale(locale: string): boolean;
    /**
     * 切换TOC的模式（极简 or 展开）
     * @param {'full'|'pure'|''} focusModel 是否强制切换模式，如果为空，则根据当前模式切换
     */
    toggleToc(focusModel?: "full" | "pure" | ""): void;
    /**
     * 清空流程会话中添加的虚拟光标
     */
    clearFlowSessionCursor(): void;
}
export type CherryOptions = import("../../types/cherry.js").CherryOptions;
export type CM6AdapterType = import("../../types/editor.js").CM6Adapter;
import { CherryStatic } from './CherryStatic.js';
import Event from './Event.js';
import Toc from './toolbars/Toc.js';
import Previewer from './Previewer.js';
import Toolbar from './toolbars/Toolbar.js';
import ToolbarRight from './toolbars/ToolbarRight.js';
import Sidebar from './toolbars/Sidebar.js';
import HiddenToolbar from './toolbars/HiddenToolbar.js';
import FloatMenu from './toolbars/FloatMenu.js';
import Bubble from './toolbars/Bubble.js';
import Editor from './Editor.js';
