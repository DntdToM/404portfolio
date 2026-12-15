export type Locale = 'en' | 'vi';
export type VisualMode = 'optic' | 'forensic';

export interface TranslationDictionary {
  meta: {
    titleSuffix: string;
    description: string;
  };
  hud: {
    navHome: string;
    navArchive: string;
    navLogs: string;
    navBlog: string;
    navSignal: string;
    modeLabel: string;
    modeOptic: string;
    modeForensic: string;
    localeLabel: string;
    cliHint: string;
    cursorLabel: string;
  };
  hero: {
    indexTag: string;
    titleLine1: string;
    titleLine2: string;
    microCopyTop: string;
    microCopyBottom: string;
    descriptor: string;
    scrollPrompt: string;
    statusNominal: string;
    statusForensic: string;
  };
  gallery: {
    sectionCode: string;
    sectionTitle: string;
    sectionSubtitle: string;
    inspectAction: string;
    verifyAction: string;
    verifying: string;
    verifiedOk: string;
    verifiedFail: string;
    checksumLabel: string;
    plateLabel: string;
    loupeHint: string;
  };
  lightbox: {
    closeLabel: string;
    prevLabel: string;
    nextLabel: string;
    modeOriginal: string;
    modeXray: string;
    modeLsb: string;
    modeSplit: string;
    splitSliderLabel: string;
    histogramTitle: string;
    histogramSubtitle: string;
    lsbTitle: string;
    lsbDecodedLabel: string;
    lsbEmptyLabel: string;
    lsbLoading: string;
    integrityTitle: string;
    integrityRun: string;
    exifTitle: string;
    rawAssetNote: string;
  };
  research: {
    sectionCode: string;
    sectionTitle: string;
    sectionSubtitle: string;
    readLog: string;
    topologyLabel: string;
    backToVoid: string;
    severityLabel: string;
    hashLabel: string;
    yearLabel: string;
    tableOfContents: string;
  };
  blog: {
    sectionCode: string;
    sectionTitle: string;
    sectionSubtitle: string;
    viewAll: string;
    readPost: string;
    backToBlog: string;
    backToVoid: string;
    tocTitle: string;
    publishedLabel: string;
    categoryLabel: string;
    tagsLabel: string;
    langNoteVi: string;
    langNoteEn: string;
    minRead: string;
    emptyState: string;
  };
  terminal: {
    sectionCode: string;
    sectionTitle: string;
    promptHint: string;
    placeholderCmd: string;
    runBtn: string;
    copyPgpBtn: string;
    copiedPgp: string;
    verifyFpBtn: string;
    fpVerifiedMsg: string;
    signalFormTitle: string;
    emailPlaceholder: string;
    messagePlaceholder: string;
    sendSignalBtn: string;
    signalSentNote: string;
    signalMailtoFallback: string;
    helpOutput: string;
    unknownCmd: string;
    shortcutTip: string;
  };
  notFound: {
    code: string;
    title: string;
    description: string;
    returnHome: string;
  };
}
