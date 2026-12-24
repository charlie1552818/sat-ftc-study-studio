export type QuestionType = '单选题' | '多选题' | '代码填空题' | '证明推导题' | '文献分析题';

export type PaperGroup = 'manuscript' | 'terminology' | 'code' | 'reference';

export interface EvidenceItem {
  sourceKind: PaperGroup;
  docCode: string;
  docTitle: string;
  page: number;
  totalPages: number;
  section: string;
  quote: string;
  whyRelevant: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  matchStatus?: 'exact' | 'normalized' | 'fallback';
}

export interface QuestionFigure {
  imageUrl: string;
  caption: string;
  imageWidth: number;
  imageHeight: number;
  figureKey?: string;
}

export interface CodeBlank {
  id: string;
  label: string;
  placeholder?: string;
  acceptedAnswers: string[];
  hint?: string;
}

export interface CodeSnippet {
  language: 'matlab' | 'r' | 'latex';
  filePath: string;
  template: string;
}

export interface QuestionOption {
  key: string;
  text: string;
}

export interface StudyQuestion {
  id: string;
  paperId: number;
  paperCode: string;
  num: number;
  type: QuestionType;
  title: string;
  moduleTag: string;
  sectionTag: string;
  difficulty: '基础' | '进阶' | '困难';
  stemMarkdown: string;
  questionFigure?: QuestionFigure;
  codeSnippet?: CodeSnippet;
  blanks?: CodeBlank[];
  options: QuestionOption[];
  answerKeys: string[];
  answerMarkdown: string;
  evidence: EvidenceItem[];
}

export interface StudyPaper {
  id: number;
  code: string;
  refNum?: number;
  group: PaperGroup;
  track: string;
  title: string;
  subtitle: string;
  authors: string;
  venue: string;
  totalPages: number;
  docCode: string;
  themeTag?: string;
  questionCount: number;
  mcqCount: number;
  blankCount?: number;
  openCount: number;
  questionIds: string[];
}

export interface ProofChainNode {
  label: string;
  page: number;
  questionIds: string[];
}

export interface ProofChain {
  id: string;
  code: string;
  title: string;
  summary: string;
  nodes: ProofChainNode[];
}

export interface StudyDataset {
  summary: {
    sourceTitle: string;
    totalPapers: number;
    manuscriptPaperCount: number;
    terminologyPaperCount?: number;
    codePaperCount?: number;
    referencePaperCount: number;
    totalQuestions: number;
    typeCounts: Record<string, number>;
    totalEvidenceImages: number;
    totalQuestionFigures?: number;
    uniqueDocsCited: number;
  };
  papers: StudyPaper[];
  proofChains: ProofChain[];
  questions: StudyQuestion[];
}

export type SelfRating = 'mastered' | 'fuzzy' | 'missed';

export interface AttemptRecord {
  ts: number;
  mode: 'instant' | 'exam';
  round?: number;
  selected?: string[];
  blankSummary?: string;
  isCorrect?: boolean;
  selfRating?: SelfRating;
}

export interface PaperSubmission {
  id: string;
  paperId: number;
  paperCode: string;
  paperTitle: string;
  round?: number;
  ts: number;
  objectiveCorrect: number;
  objectiveTotal: number;
  openMastered: number;
  openRated: number;
  accuracyPct: number;
  wrongQuestionIds: string[];
}

export interface PracticeState {
  doneKeys: Record<string, boolean>;
  bookmarkedKeys: Record<string, boolean>;
  selectedOptions: Record<string, string[]>;
  blankAnswers?: Record<string, Record<string, string>>;
  submittedKeys: Record<string, boolean>;
  selfNotes: Record<string, string>;
  selfDrafts: Record<string, string>;
  selfRatings: Record<string, SelfRating>;
  srsNextDue: Record<string, number>;
  srsStreak: Record<string, number>;
  attemptHistory: Record<string, AttemptRecord[]>;
  paperSubmissions: PaperSubmission[];
  paperRounds?: Record<number, number>;
}

export type AppView = 'mockbank' | 'proofmap' | 'library';
