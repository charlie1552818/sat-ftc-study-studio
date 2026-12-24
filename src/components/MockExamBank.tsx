import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Grid2x2,
  History,
  Layers,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Shuffle,
  Star,
  Timer,
  TrendingUp,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  EvidenceItem,
  PaperGroup,
  PracticeState,
  QuestionType,
  SelfRating,
  StudyDataset,
  StudyQuestion,
} from '../types/study';
import { gradeQuestionBlanks } from '../utils/blankGrading';
import {
  buildEvidenceDownloadName,
  downloadDecryptedEvidenceImage,
} from '../utils/evidenceDownload';
import { copyElementScreenshotToClipboard } from '../utils/questionScreenshot';
import { computeNextSrsDue } from '../utils/storage';
import {
  buildShuffledOptions,
  getSessionShuffleSalt,
  remapShuffledAnswerMarkdown,
} from '../utils/optionShuffle';
import { CodeFillBlankBlock } from './CodeFillBlankBlock';
import { EncryptedImage } from './EncryptedImage';
import { EvidenceStrip } from './EvidenceStrip';
import { RichMathMarkdown } from './RichMathMarkdown';
import {
  MobileSheet,
  PaperCombobox,
  ScrollStrip,
  ToastNotice,
  ToggleSwitch,
  UsageTipPopover,
} from './UiPrimitives';

type BankTab = 'papers' | 'custom' | 'srs' | 'wrong' | 'bookmarks' | 'search';
type PracticeMode = 'instant' | 'exam';

interface MockExamBankProps {
  dataset: StudyDataset;
  practice: PracticeState;
  onChangePractice: (updater: (prev: PracticeState) => PracticeState) => void;
  onZoomEvidence: (item: EvidenceItem) => void;
  jumpQuestionId: string | null;
  onClearJump: () => void;
  jumpPaperId: number | null;
  onClearJumpPaper: () => void;
  jumpTab?: 'papers' | 'srs' | null;
  onClearJumpTab?: () => void;
  onQuizFocusChange?: (active: boolean) => void;
}

function isMcq(q: StudyQuestion): boolean {
  return q.type === '单选题' || q.type === '多选题';
}

function isCodeBlank(q: StudyQuestion): boolean {
  return q.type === '代码填空题' && Boolean(q.codeSnippet) && (q.blanks?.length || 0) > 0;
}

function isObjective(q: StudyQuestion): boolean {
  return isMcq(q) || isCodeBlank(q);
}

function arraysEqualAsSets(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
}

function isObjectiveCorrect(q: StudyQuestion, practice: PracticeState): boolean {
  if (isMcq(q)) {
    const picked = practice.selectedOptions[q.id] || [];
    return picked.length > 0 && arraysEqualAsSets(picked, q.answerKeys);
  }
  if (isCodeBlank(q)) {
    return gradeQuestionBlanks(q, practice.blankAnswers?.[q.id]).allCorrect;
  }
  return false;
}

function isQuestionWrong(q: StudyQuestion, practice: PracticeState): boolean {
  if (isMcq(q)) {
    if (!practice.submittedKeys[q.id]) return false;
    const picked = practice.selectedOptions[q.id] || [];
    return picked.length > 0 && !arraysEqualAsSets(picked, q.answerKeys);
  }
  if (isCodeBlank(q)) {
    if (!practice.submittedKeys[q.id]) return false;
    return !gradeQuestionBlanks(q, practice.blankAnswers?.[q.id]).allCorrect;
  }
  return practice.selfRatings[q.id] === 'missed' || practice.selfRatings[q.id] === 'fuzzy';
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function shufflePool<T>(arr: T[], seed = Date.now()): T[] {
  const copy = [...arr];
  let s = seed >>> 0;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function MockExamBank({
  dataset,
  practice,
  onChangePractice,
  onZoomEvidence,
  jumpQuestionId,
  onClearJump,
  jumpPaperId,
  onClearJumpPaper,
  jumpTab,
  onClearJumpTab,
  onQuizFocusChange,
}: MockExamBankProps) {
  const [tab, setTab] = useState<BankTab>('papers');
  const [paperScope, setPaperScope] = useState<'all' | PaperGroup>('manuscript');
  const [paperQuery, setPaperQuery] = useState('');
  const [showShelfGrid, setShowShelfGrid] = useState(false);
  const [showTrend, setShowTrend] = useState(false);
  const [activePaperId, setActivePaperId] = useState<number>(dataset.papers[0]?.id ?? 1);
  const [mode, setMode] = useState<PracticeMode>('instant');
  const [shuffleOpts, setShuffleOpts] = useState(true);
  const [showImages, setShowImages] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'ALL' | QuestionType>('ALL');
  const [diffFilter, setDiffFilter] = useState<'ALL' | '基础' | '进阶' | '困难'>('ALL');
  const [searchText, setSearchText] = useState('');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [retryNonceMap, setRetryNonceMap] = useState<Record<string, number>>({});
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const [showHistoryMap, setShowHistoryMap] = useState<Record<string, boolean>>({});
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [capturingScreenshot, setCapturingScreenshot] = useState(false);

  const [customGroup, setCustomGroup] = useState<'all' | PaperGroup>('all');
  const [customObjectiveOnly, setCustomObjectiveOnly] = useState(false);
  const [customCount, setCustomCount] = useState(20);
  const [customIds, setCustomIds] = useState<string[]>([]);
  const [adhocIds, setAdhocIds] = useState<string[] | null>(null);

  const [timerDurationMin, setTimerDurationMin] = useState(60);
  const [timerRemainingSec, setTimerRemainingSec] = useState(60 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const sessionSalt = useMemo(() => getSessionShuffleSalt(), []);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const captureRef = useRef<HTMLDivElement | null>(null);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  useEffect(() => {
    if (!jumpTab) return;
    setTab(jumpTab);
    setAdhocIds(null);
    setCurrentIdx(0);
    onClearJumpTab?.();
  }, [jumpTab, onClearJumpTab]);

  useEffect(() => {
    if (!jumpPaperId) return;
    const found = dataset.papers.find((p) => p.id === jumpPaperId);
    if (found) {
      setTab('papers');
      setPaperScope(found.group);
      setActivePaperId(found.id);
      setTypeFilter('ALL');
      setDiffFilter('ALL');
      setAdhocIds(null);
      setCurrentIdx(0);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    onClearJumpPaper();
  }, [jumpPaperId, dataset.papers, onClearJumpPaper]);

  useEffect(() => {
    if (!jumpQuestionId) return;
    const targetQ = dataset.questions.find((q) => q.id === jumpQuestionId);
    if (targetQ) {
      const targetPaper = dataset.papers.find((p) => p.id === targetQ.paperId);
      setTab('papers');
      if (targetPaper) setPaperScope(targetPaper.group);
      setActivePaperId(targetQ.paperId);
      setTypeFilter('ALL');
      setDiffFilter('ALL');
      setAdhocIds(null);
      const pqs = dataset.questions.filter((q) => q.paperId === targetQ.paperId);
      const idx = pqs.findIndex((q) => q.id === targetQ.id);
      setCurrentIdx(Math.max(0, idx));
    }
    onClearJump();
  }, [jumpQuestionId, dataset.questions, dataset.papers, onClearJump]);

  const nowTs = Date.now();

  const stats = useMemo(() => {
    let doneCount = 0;
    let objSubmitted = 0;
    let objCorrect = 0;
    let wrongCount = 0;
    let bookmarkCount = 0;
    let srsDueCount = 0;

    for (const q of dataset.questions) {
      if (practice.doneKeys[q.id]) doneCount++;
      if (practice.bookmarkedKeys[q.id]) bookmarkCount++;
      if (isQuestionWrong(q, practice)) wrongCount++;
      if (isObjective(q) && practice.submittedKeys[q.id]) {
        objSubmitted++;
        if (isObjectiveCorrect(q, practice)) objCorrect++;
      }
      const due = practice.srsNextDue[q.id];
      if (due !== undefined && due <= nowTs) srsDueCount++;
    }
    const accuracyPct = objSubmitted > 0 ? Math.round((objCorrect / objSubmitted) * 100) : null;
    return {
      doneCount,
      objSubmitted,
      objCorrect,
      accuracyPct,
      wrongCount,
      bookmarkCount,
      srsDueCount,
    };
  }, [dataset.questions, practice, nowTs]);

  const paperById = useMemo(() => {
    const m = new Map<number, (typeof dataset.papers)[number]>();
    dataset.papers.forEach((p) => m.set(p.id, p));
    return m;
  }, [dataset.papers]);

  const qById = useMemo(() => {
    const m = new Map<string, StudyQuestion>();
    dataset.questions.forEach((q) => m.set(q.id, q));
    return m;
  }, [dataset.questions]);

  const generateCustomSprint = (
    grp: 'all' | PaperGroup = customGroup,
    objOnly: boolean = customObjectiveOnly,
    cnt: number = customCount,
  ) => {
    let pool = dataset.questions.filter((q) => {
      if (grp !== 'all') {
        const p = paperById.get(q.paperId);
        if (p?.group !== grp) return false;
      }
      if (objOnly && !isObjective(q)) return false;
      return true;
    });
    pool = shufflePool(pool, Date.now());
    const sliced = cnt === 0 ? pool : pool.slice(0, cnt);
    setCustomIds(sliced.map((q) => q.id));
    setAdhocIds(null);
    setCurrentIdx(0);
  };

  useEffect(() => {
    if (tab === 'custom' && customIds.length === 0 && dataset.questions.length > 0) {
      generateCustomSprint();
    }
  }, [tab, customIds.length, dataset.questions.length]);

  const filteredPaperCards = useMemo(() => {
    const kw = paperQuery.trim().toLowerCase();
    return dataset.papers.filter((p) => {
      if (paperScope !== 'all' && p.group !== paperScope) return false;
      if (!kw) return true;
      return (
        p.code.toLowerCase().includes(kw) ||
        p.title.toLowerCase().includes(kw) ||
        p.subtitle.toLowerCase().includes(kw) ||
        p.authors.toLowerCase().includes(kw) ||
        p.venue.toLowerCase().includes(kw) ||
        (p.themeTag || '').toLowerCase().includes(kw)
      );
    });
  }, [dataset.papers, paperScope, paperQuery]);

  const activePaper = useMemo(
    () => dataset.papers.find((p) => p.id === activePaperId) || dataset.papers[0],
    [dataset.papers, activePaperId],
  );

  const activePaperIndex = useMemo(
    () => dataset.papers.findIndex((p) => p.id === activePaper?.id),
    [dataset.papers, activePaper],
  );

  const activeRound = activePaper ? practice.paperRounds?.[activePaper.id] || 1 : 1;

  const baseQueue = useMemo(() => {
    if (adhocIds && adhocIds.length > 0) {
      return adhocIds.map((id) => qById.get(id)).filter((x): x is StudyQuestion => Boolean(x));
    }
    if (tab === 'papers') {
      return dataset.questions.filter((q) => q.paperId === activePaper?.id);
    }
    if (tab === 'custom') {
      return customIds.map((id) => qById.get(id)).filter((x): x is StudyQuestion => Boolean(x));
    }
    if (tab === 'wrong') {
      return dataset.questions.filter((q) => isQuestionWrong(q, practice));
    }
    if (tab === 'bookmarks') {
      return dataset.questions.filter((q) => Boolean(practice.bookmarkedKeys[q.id]));
    }
    if (tab === 'srs') {
      return dataset.questions
        .filter((q) => {
          const due = practice.srsNextDue[q.id];
          return due !== undefined && due <= nowTs;
        })
        .sort((a, b) => (practice.srsNextDue[a.id] || 0) - (practice.srsNextDue[b.id] || 0));
    }
    const kw = searchText.trim().toLowerCase();
    return kw
      ? dataset.questions.filter(
          (q) =>
            q.id.toLowerCase().includes(kw) ||
            q.paperCode.toLowerCase().includes(kw) ||
            q.title.toLowerCase().includes(kw) ||
            q.stemMarkdown.toLowerCase().includes(kw) ||
            q.answerMarkdown.toLowerCase().includes(kw) ||
            q.moduleTag.toLowerCase().includes(kw) ||
            q.sectionTag.toLowerCase().includes(kw) ||
            (q.codeSnippet?.filePath.toLowerCase().includes(kw) ?? false) ||
            (q.codeSnippet?.template.toLowerCase().includes(kw) ?? false) ||
            q.evidence.some(
              (ev) => ev.docTitle.toLowerCase().includes(kw) || ev.quote.toLowerCase().includes(kw),
            ),
        )
      : dataset.questions.slice(0, 48);
  }, [adhocIds, tab, activePaper, dataset.questions, customIds, practice, searchText, nowTs, qById]);

  const visibleQuestions = useMemo(() => {
    let pool = baseQueue;
    if (typeFilter !== 'ALL') pool = pool.filter((q) => q.type === typeFilter);
    if (diffFilter !== 'ALL') pool = pool.filter((q) => q.difficulty === diffFilter);
    return pool;
  }, [baseQueue, typeFilter, diffFilter]);

  useEffect(() => {
    if (currentIdx >= visibleQuestions.length && visibleQuestions.length > 0) {
      setCurrentIdx(0);
    }
  }, [visibleQuestions.length, currentIdx]);

  useEffect(() => {
    onQuizFocusChange?.(tab !== 'search' && visibleQuestions.length > 0);
    return () => onQuizFocusChange?.(false);
  }, [tab, visibleQuestions.length, onQuizFocusChange]);

  useEffect(() => {
    if (!timerRunning || mode !== 'exam') return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, mode]);

  const currentQ = tab !== 'search' ? visibleQuestions[currentIdx] || null : null;
  const currentQPaper = currentQ ? paperById.get(currentQ.paperId) || activePaper : activePaper;

  const shuffledBundle = useMemo(() => {
    if (!currentQ || !isMcq(currentQ)) return null;
    return buildShuffledOptions(
      currentQ.options,
      (o) => o.key,
      (o) => o.text,
      currentQ.id,
      activeRound,
      retryNonceMap[currentQ.id] || 0,
      sessionSalt,
      shuffleOpts,
    );
  }, [currentQ, activeRound, retryNonceMap, sessionSalt, shuffleOpts]);

  const isLockedInstant =
    Boolean(currentQ) &&
    isObjective(currentQ!) &&
    mode === 'instant' &&
    Boolean(practice.submittedKeys[currentQ!.id]) &&
    tab !== 'wrong' &&
    tab !== 'srs';

  const handleSelectOption = (q: StudyQuestion, origKey: string) => {
    if (
      mode === 'instant' &&
      practice.submittedKeys[q.id] &&
      tab !== 'wrong' &&
      tab !== 'srs'
    ) {
      return;
    }
    onChangePractice((prev) => {
      const prevPicked = prev.selectedOptions[q.id] || [];
      let nextPicked: string[];
      if (q.type === '单选题') {
        nextPicked = [origKey];
      } else {
        nextPicked = prevPicked.includes(origKey)
          ? prevPicked.filter((k) => k !== origKey)
          : [...prevPicked, origKey].sort();
      }

      const nextState: PracticeState = {
        ...prev,
        selectedOptions: { ...prev.selectedOptions, [q.id]: nextPicked },
      };

      if (mode === 'instant' && q.type === '单选题') {
        const correct = arraysEqualAsSets(nextPicked, q.answerKeys);
        const srs = computeNextSrsDue(correct ? 'correct' : 'wrong', prev.srsStreak[q.id] || 0);
        nextState.submittedKeys = { ...prev.submittedKeys, [q.id]: true };
        nextState.doneKeys = { ...prev.doneKeys, [q.id]: true };
        nextState.srsNextDue = { ...prev.srsNextDue, [q.id]: srs.nextDue };
        nextState.srsStreak = { ...prev.srsStreak, [q.id]: srs.nextStreak };
        nextState.attemptHistory = {
          ...prev.attemptHistory,
          [q.id]: [
            ...(prev.attemptHistory[q.id] || []),
            {
              ts: Date.now(),
              mode: 'instant' as const,
              round: activeRound,
              selected: nextPicked,
              isCorrect: correct,
            },
          ].slice(-12),
        };
      }
      return nextState;
    });
  };

  const handleSubmitSingleMcq = (q: StudyQuestion) => {
    const picked = practice.selectedOptions[q.id] || [];
    if (picked.length === 0) return;
    const correct = arraysEqualAsSets(picked, q.answerKeys);
    onChangePractice((prev) => {
      const srs = computeNextSrsDue(correct ? 'correct' : 'wrong', prev.srsStreak[q.id] || 0);
      return {
        ...prev,
        submittedKeys: { ...prev.submittedKeys, [q.id]: true },
        doneKeys: { ...prev.doneKeys, [q.id]: true },
        srsNextDue: { ...prev.srsNextDue, [q.id]: srs.nextDue },
        srsStreak: { ...prev.srsStreak, [q.id]: srs.nextStreak },
        attemptHistory: {
          ...prev.attemptHistory,
          [q.id]: [
            ...(prev.attemptHistory[q.id] || []),
            { ts: Date.now(), mode, round: activeRound, selected: picked, isCorrect: correct },
          ].slice(-12),
        },
      };
    });
  };

  const handleChangeBlank = (q: StudyQuestion, blankId: string, value: string) => {
    onChangePractice((prev) => ({
      ...prev,
      blankAnswers: {
        ...(prev.blankAnswers || {}),
        [q.id]: {
          ...(prev.blankAnswers?.[q.id] || {}),
          [blankId]: value,
        },
      },
    }));
  };

  const handleSubmitSingleBlank = (q: StudyQuestion) => {
    const ans = practice.blankAnswers?.[q.id] || {};
    const grade = gradeQuestionBlanks(q, ans);
    if (grade.filled === 0) return;
    const ok = grade.allCorrect;
    onChangePractice((prev) => {
      const srs = computeNextSrsDue(ok ? 'correct' : 'wrong', prev.srsStreak[q.id] || 0);
      return {
        ...prev,
        submittedKeys: { ...prev.submittedKeys, [q.id]: true },
        doneKeys: { ...prev.doneKeys, [q.id]: true },
        srsNextDue: { ...prev.srsNextDue, [q.id]: srs.nextDue },
        srsStreak: { ...prev.srsStreak, [q.id]: srs.nextStreak },
        attemptHistory: {
          ...prev.attemptHistory,
          [q.id]: [
            ...(prev.attemptHistory[q.id] || []),
            {
              ts: Date.now(),
              mode,
              round: activeRound,
              blankSummary: `${grade.correctCount}/${grade.total}`,
              isCorrect: ok,
            },
          ].slice(-12),
        },
      };
    });
  };

  const handleRateOpen = (q: StudyQuestion, rating: SelfRating) => {
    setRevealedKeys((r) => ({ ...r, [q.id]: true }));
    onChangePractice((prev) => {
      const outcome = rating === 'mastered' ? 'correct' : rating === 'fuzzy' ? 'fuzzy' : 'wrong';
      const srs = computeNextSrsDue(outcome, prev.srsStreak[q.id] || 0);
      return {
        ...prev,
        selfRatings: { ...prev.selfRatings, [q.id]: rating },
        doneKeys: { ...prev.doneKeys, [q.id]: true },
        srsNextDue: { ...prev.srsNextDue, [q.id]: srs.nextDue },
        srsStreak: { ...prev.srsStreak, [q.id]: srs.nextStreak },
        attemptHistory: {
          ...prev.attemptHistory,
          [q.id]: [
            ...(prev.attemptHistory[q.id] || []),
            { ts: Date.now(), mode, round: activeRound, selfRating: rating },
          ].slice(-12),
        },
      };
    });
  };

  const handleRedoCurrent = () => {
    if (!currentQ) return;
    onChangePractice((prev) => {
      const nextSub = { ...prev.submittedKeys };
      const nextSel = { ...prev.selectedOptions };
      const nextBlank = { ...(prev.blankAnswers || {}) };
      const nextRate = { ...prev.selfRatings };
      const nextDone = { ...prev.doneKeys };
      delete nextSub[currentQ.id];
      delete nextSel[currentQ.id];
      delete nextBlank[currentQ.id];
      delete nextRate[currentQ.id];
      delete nextDone[currentQ.id];
      return {
        ...prev,
        submittedKeys: nextSub,
        selectedOptions: nextSel,
        blankAnswers: nextBlank,
        selfRatings: nextRate,
        doneKeys: nextDone,
      };
    });
    setRetryNonceMap((prev) => ({ ...prev, [currentQ.id]: (prev[currentQ.id] || 0) + 1 }));
    setRevealedKeys((prev) => ({ ...prev, [currentQ.id]: false }));
    flashToast(isCodeBlank(currentQ) ? '已清空填空并重置当前题目' : '已重置当前题目并重新乱序选项');
  };

  const handleSubmitQueue = () => {
    if (visibleQuestions.length === 0) return;
    onChangePractice((prev) => {
      const nextSub = { ...prev.submittedKeys };
      const nextDone = { ...prev.doneKeys };
      const nextDue = { ...prev.srsNextDue };
      const nextStreak = { ...prev.srsStreak };
      let objCorrect = 0;
      let objTotal = 0;
      let openMastered = 0;
      let openRated = 0;
      const wrongIds: string[] = [];

      for (const q of visibleQuestions) {
        if (isObjective(q)) {
          objTotal++;
          nextSub[q.id] = true;
          let hasAnswer = false;
          let ok = false;
          if (isMcq(q)) {
            const picked = prev.selectedOptions[q.id] || [];
            hasAnswer = picked.length > 0;
            ok = arraysEqualAsSets(picked, q.answerKeys);
          } else if (isCodeBlank(q)) {
            const g = gradeQuestionBlanks(q, prev.blankAnswers?.[q.id]);
            hasAnswer = g.filled > 0;
            ok = g.allCorrect;
          }
          if (hasAnswer) nextDone[q.id] = true;
          if (ok) objCorrect++;
          else wrongIds.push(q.id);
          const srs = computeNextSrsDue(ok ? 'correct' : 'wrong', prev.srsStreak[q.id] || 0);
          nextDue[q.id] = srs.nextDue;
          nextStreak[q.id] = srs.nextStreak;
        } else {
          const rt = prev.selfRatings[q.id];
          if (rt) {
            openRated++;
            if (rt === 'mastered') openMastered++;
            else wrongIds.push(q.id);
          }
        }
      }

      const denom = objTotal + openRated;
      const acc = denom > 0 ? Math.round(((objCorrect + openMastered) / denom) * 100) : 0;
      const record = {
        id: `sub-${Date.now()}`,
        paperId: tab === 'papers' && activePaper ? activePaper.id : 0,
        paperCode: tab === 'papers' && activePaper ? activePaper.code : tab.toUpperCase(),
        paperTitle: tab === 'papers' && activePaper ? activePaper.title : '专题冲刺卷',
        round: activeRound,
        ts: Date.now(),
        objectiveCorrect: objCorrect,
        objectiveTotal: objTotal,
        openMastered,
        openRated,
        accuracyPct: acc,
        wrongQuestionIds: wrongIds,
      };
      return {
        ...prev,
        submittedKeys: nextSub,
        doneKeys: nextDone,
        srsNextDue: nextDue,
        srsStreak: nextStreak,
        paperSubmissions: [...prev.paperSubmissions, record],
      };
    });

    const rev: Record<string, boolean> = {};
    for (const q of visibleQuestions) rev[q.id] = true;
    setRevealedKeys((prev) => ({ ...prev, ...rev }));
    flashToast('已交卷结算并记入正确率走势');
  };

  const handleStartNextRound = () => {
    if (visibleQuestions.length === 0) return;
    const ids = new Set(visibleQuestions.map((q) => q.id));
    onChangePractice((prev) => {
      const prune = <T,>(rec: Record<string, T>) => {
        const next: Record<string, T> = {};
        for (const [k, v] of Object.entries(rec)) {
          if (!ids.has(k)) next[k] = v;
        }
        return next;
      };
      const nextRounds = { ...(prev.paperRounds || {}) };
      if (tab === 'papers' && activePaper) {
        nextRounds[activePaper.id] = (nextRounds[activePaper.id] || 1) + 1;
      }
      return {
        ...prev,
        doneKeys: prune(prev.doneKeys),
        selectedOptions: prune(prev.selectedOptions),
        blankAnswers: prune(prev.blankAnswers || {}),
        submittedKeys: prune(prev.submittedKeys),
        selfRatings: prune(prev.selfRatings),
        paperRounds: nextRounds,
      };
    });
    setRevealedKeys((prev) => {
      const next = { ...prev };
      ids.forEach((id) => delete next[id]);
      return next;
    });
    setCurrentIdx(0);
    flashToast(`已开启第 ${activeRound + 1} 轮重刷`);
  };

  const handleCopyQuestionScreenshot = () => {
    if (!currentQ || capturingScreenshot) return;
    setCapturingScreenshot(true);

    const prepareAndGetNode = async (): Promise<HTMLElement | null> => {
      await new Promise<void>((resolve) =>
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())),
      );
      return captureRef.current;
    };

    const cleanup = () => {
      setCapturingScreenshot(false);
    };

    void copyElementScreenshotToClipboard(
      prepareAndGetNode,
      cleanup,
      `${currentQ.id}-题目与作答.png`,
    )
      .then((outcome) => {
        if (outcome === 'copied') {
          flashToast('已复制题目与作答截图到剪贴板，不含解析，可直接粘贴');
        } else {
          flashToast('当前浏览器未开放图片剪贴板写入，已改为下载 PNG 截图');
        }
      })
      .catch(() => {
        flashToast('截图生成失败，请刷新页面后重试');
      });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (tab === 'search') return;
      if (e.key === 'ArrowLeft') {
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setCurrentIdx((i) => Math.min(Math.max(0, visibleQuestions.length - 1), i + 1));
      } else if (currentQ && isMcq(currentQ) && shuffledBundle) {
        const map: Record<string, number> = {
          a: 0,
          b: 1,
          c: 2,
          d: 3,
          '1': 0,
          '2': 1,
          '3': 2,
          '4': 3,
        };
        const idx = map[e.key.toLowerCase()];
        if (idx !== undefined && shuffledBundle.entries[idx]) {
          handleSelectOption(currentQ, shuffledBundle.entries[idx].originalKey);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, visibleQuestions.length, currentQ, shuffledBundle, mode, practice.submittedKeys]);

  const queueStats = useMemo(() => {
    let done = 0;
    let correct = 0;
    let wrong = 0;
    let fuzzy = 0;
    let objDone = 0;
    let objTotal = 0;
    let openDone = 0;
    let openTotal = 0;

    for (const q of visibleQuestions) {
      if (isObjective(q)) {
        objTotal++;
        if (practice.submittedKeys[q.id]) {
          done++;
          objDone++;
          if (isObjectiveCorrect(q, practice)) correct++;
          else wrong++;
        }
      } else {
        openTotal++;
        const rt = practice.selfRatings[q.id];
        if (rt) {
          done++;
          openDone++;
          if (rt === 'mastered') correct++;
          else if (rt === 'fuzzy') fuzzy++;
          else wrong++;
        }
      }
    }
    const liveAcc = done > 0 ? Math.round((correct / done) * 100) : null;
    const totalPct = visibleQuestions.length > 0 ? Math.round((done / visibleQuestions.length) * 100) : 0;
    return { done, correct, wrong, fuzzy, objDone, objTotal, openDone, openTotal, liveAcc, totalPct };
  }, [visibleQuestions, practice]);

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(practice, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sat-ftc-study-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    flashToast('已导出刷题进度备份');
  };

  const handleImportBackup: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<PracticeState>;
        onChangePractice((prev) => ({ ...prev, ...parsed }));
        flashToast('已导入刷题进度备份');
      } catch {
        flashToast('备份文件格式无法解析');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyPrompt = async () => {
    if (!currentQ) return;
    const ev = currentQ.evidence[0];
    const prompt = `请精讲以下卫星动力论文与代码考题：\n题号：${currentQ.id}（${currentQ.paperCode}）\n标题：${currentQ.title}\n题干：${currentQ.stemMarkdown}${
      currentQ.codeSnippet ? `\n代码片段 (${currentQ.codeSnippet.filePath}):\n${currentQ.codeSnippet.template}` : ''
    }${ev ? `\n原文出处：${ev.docTitle} P${ev.page}\n原文引句："${ev.quote}"` : ''}`;
    try {
      await navigator.clipboard.writeText(prompt);
      flashToast('已复制 AI 精讲提问词');
    } catch {
      // ignore
    }
  };

  const recentSubmissions = practice.paperSubmissions.slice(-8);
  const mcqTotal =
    (dataset.summary.typeCounts['单选题'] || 0) + (dataset.summary.typeCounts['多选题'] || 0);
  const blankTotal = dataset.summary.typeCounts['代码填空题'] || 0;
  const openTotal = dataset.summary.totalQuestions - mcqTotal - blankTotal;
  const terminologyPaperCount =
    dataset.summary.terminologyPaperCount ??
    dataset.papers.filter((p) => p.group === 'terminology').length;
  const codePaperCount =
    dataset.summary.codePaperCount ?? dataset.papers.filter((p) => p.group === 'code').length;

  const renderAnswerSheet = (onAfterSelect?: () => void) => (
    <div className="sheet-card">
      <div className="sheet-card__head">
        <div>
          <strong>答题卡</strong>
          <span className="sheet-card__sub num">
            {visibleQuestions.length} 题 · 第 {activeRound} 轮
          </span>
        </div>
        <span className="badge badge--accent num">
          已做 {queueStats.done}/{visibleQuestions.length}
        </span>
      </div>

      <div className="sheet-live-acc num" aria-label="实时正确率">
        <span className="sheet-live-acc__ok">对 {queueStats.correct}</span>
        <span>·</span>
        <span className="sheet-live-acc__err">错 {queueStats.wrong}</span>
        {queueStats.fuzzy > 0 && (
          <>
            <span>·</span>
            <span className="sheet-live-acc__fuzzy">模糊 {queueStats.fuzzy}</span>
          </>
        )}
        <strong
          className={
            queueStats.liveAcc === null
              ? 'sheet-live-acc__pct'
              : queueStats.liveAcc >= 80
                ? 'sheet-live-acc__pct sheet-live-acc__pct--good'
                : queueStats.liveAcc >= 60
                  ? 'sheet-live-acc__pct sheet-live-acc__pct--mid'
                  : 'sheet-live-acc__pct sheet-live-acc__pct--bad'
          }
        >
          实时 {queueStats.liveAcc !== null ? `${queueStats.liveAcc}%` : '—'}
        </strong>
      </div>

      <div className="sheet-progress">
        <div className="mini-progress">
          <span className="mini-progress__fill" style={{ width: `${queueStats.totalPct}%` }} />
        </div>
        <div className="sheet-progress__meta num">
          <span>
            客观 {queueStats.objDone}/{queueStats.objTotal}
          </span>
          <span>
            解答 {queueStats.openDone}/{queueStats.openTotal}
          </span>
        </div>
      </div>

      <div className="sheet-grid">
        {visibleQuestions.map((q, idx) => {
          const picked = practice.selectedOptions[q.id] || [];
          const blankGrade = isCodeBlank(q)
            ? gradeQuestionBlanks(q, practice.blankAnswers?.[q.id])
            : null;
          const submitted = Boolean(practice.submittedKeys[q.id]);
          const rt = practice.selfRatings[q.id];
          const hasDraft = Boolean(practice.selfDrafts[q.id]?.trim());
          const isOk = isObjective(q)
            ? submitted && isObjectiveCorrect(q, practice)
            : rt === 'mastered';
          const isWrong = isObjective(q)
            ? submitted && !isObjectiveCorrect(q, practice)
            : rt === 'missed';
          const isFuzzy = !isObjective(q) && rt === 'fuzzy';
          const isPending =
            !submitted &&
            ((isMcq(q) && picked.length > 0) || (Boolean(blankGrade) && (blankGrade?.filled || 0) > 0));
          const isDraftOnly = !isOk && !isWrong && !isFuzzy && !isPending && hasDraft;
          const isCur = idx === currentIdx;

          let cls = 'sheet-cell num';
          if (isCur) cls += ' sheet-cell--active';
          if (isOk) cls += ' sheet-cell--ok';
          else if (isWrong) cls += ' sheet-cell--wrong';
          else if (isFuzzy) cls += ' sheet-cell--fuzzy';
          else if (isPending) cls += ' sheet-cell--picked';
          else if (isDraftOnly) cls += ' sheet-cell--done';

          return (
            <button
              key={q.id}
              type="button"
              className={cls}
              title={`${q.id} · ${q.title}`}
              onClick={() => {
                setCurrentIdx(idx);
                onAfterSelect?.();
              }}
            >
              <span>{idx + 1}</span>
              {isOk && <Check size={10} className="sheet-cell__mark" aria-hidden="true" />}
              {isWrong && <X size={10} className="sheet-cell__mark" aria-hidden="true" />}
              {isFuzzy && <span className="sheet-cell__glyph">~</span>}
              {isDraftOnly && <span className="sheet-cell__glyph">✎</span>}
              {isPending && <span className="sheet-cell__dot" />}
            </button>
          );
        })}
      </div>

      <div className="sheet-legend" aria-label="答题卡状态图例">
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--ok">✓</span>正确
        </span>
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--wrong">✕</span>错误
        </span>
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--fuzzy">~</span>模糊
        </span>
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--picked">•</span>待交
        </span>
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--cur" />当前
        </span>
      </div>

      <div className="sheet-actions">
        <button
          type="button"
          className="btn btn--primary btn--full"
          onClick={() => {
            handleSubmitQueue();
            onAfterSelect?.();
          }}
        >
          <Send size={14} aria-hidden="true" />
          <span>{mode === 'exam' ? '整卷交卷并计分' : '结算并记入正确率'}</span>
        </button>

        {queueStats.wrong > 0 && (
          <button
            type="button"
            className="btn btn--accent-outline btn--full"
            onClick={() => {
              const ids = visibleQuestions
                .filter((q) => isQuestionWrong(q, practice))
                .map((q) => q.id);
              if (ids.length > 0) {
                setAdhocIds(ids);
                setCurrentIdx(0);
                onAfterSelect?.();
              }
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>重做错题 {queueStats.wrong} 题</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn--secondary btn--full"
          onClick={() => {
            handleStartNextRound();
            onAfterSelect?.();
          }}
        >
          <Play size={14} aria-hidden="true" />
          <span>开第 {activeRound + 1} 轮重刷</span>
        </button>
      </div>
    </div>
  );

  // Prepare per-question computed state for currentQ
  const mcqState = useMemo(() => {
    if (!currentQ || !isMcq(currentQ) || !shuffledBundle) return null;
    const picked = practice.selectedOptions[currentQ.id] || [];
    const submitted = Boolean(practice.submittedKeys[currentQ.id]);
    const isCorrect = submitted && arraysEqualAsSets(picked, currentQ.answerKeys);
    const showGraded = (mode === 'instant' && submitted) || Boolean(revealedKeys[currentQ.id]);
    const displayAnswerKeys = currentQ.answerKeys
      .map((k) => shuffledBundle.origToDisplay[k] || k)
      .sort()
      .join('');
    const displayPickedKeys = picked
      .map((k) => shuffledBundle.origToDisplay[k] || k)
      .sort()
      .join('');
    const remappedAnswerMd = shuffledBundle.isShuffled
      ? remapShuffledAnswerMarkdown(currentQ.answerMarkdown, shuffledBundle.origToDisplay)
      : currentQ.answerMarkdown;
    return {
      picked,
      submitted,
      isCorrect,
      showGraded,
      displayAnswerKeys,
      displayPickedKeys,
      remappedAnswerMd,
    };
  }, [currentQ, shuffledBundle, practice.selectedOptions, practice.submittedKeys, mode, revealedKeys]);

  const blankState = useMemo(() => {
    if (!currentQ || !isCodeBlank(currentQ)) return null;
    const values = practice.blankAnswers?.[currentQ.id] || {};
    const grade = gradeQuestionBlanks(currentQ, values);
    const submitted = Boolean(practice.submittedKeys[currentQ.id]);
    const showGraded = (mode === 'instant' && submitted) || Boolean(revealedKeys[currentQ.id]);
    return { values, grade, submitted, showGraded };
  }, [currentQ, practice.blankAnswers, practice.submittedKeys, mode, revealedKeys]);

  return (
    <div className="bank-layout">
      <ToastNotice message={toastMsg} />

      {/* Page Header */}
      <header className="page-header">
        <div className="page-header__main">
          <h1>在线刷题</h1>
          <p className="page-header__sub">
            覆盖重写主稿与全 9 张 MATLAB 加 R 插图、48 张术语与 36 张符号出处高亮图、MATLAB 与 R 全套代码以及 {dataset.summary.uniqueDocsCited} 篇本地参考文献，共 {dataset.summary.totalPapers} 套卷 {dataset.summary.totalQuestions} 题，其中选择题 {mcqTotal} 道、代码填空题 {blankTotal} 道、证明与文献分析题 {openTotal} 道，附 {dataset.summary.totalEvidenceImages} 张加密高亮截图并支持一键本地下载。
          </p>
        </div>
        <div className="page-header__meta">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setShowTrend((v) => !v)}
          >
            <TrendingUp size={14} aria-hidden="true" />
            <span>{showTrend ? '收起曲线' : `正确率曲线 ${practice.paperSubmissions.length}`}</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleExportBackup}>
            <Download size={14} aria-hidden="true" />
            <span>导出进度</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => importInputRef.current?.click()}
          >
            <Upload size={14} aria-hidden="true" />
            <span>导入备份</span>
          </button>
          <UsageTipPopover
            summary="单题刷题卡片配右侧常驻答题卡，支持选择、代码填空与证明推导三类作答，点击顶部“截图复制”可直接将题目、选项与个人作答（不含解析）复制为图片到剪贴板粘贴。"
            meta={`${dataset.summary.totalPapers} 卷 · ${dataset.summary.totalQuestions} 题 · ${dataset.summary.totalEvidenceImages} 张高亮截图`}
          />
          <input
            ref={importInputRef}
            type="file"
            accept=".json"
            className="visually-hidden"
            onChange={handleImportBackup}
          />
        </div>
      </header>

      {/* 5-KPI Strip */}
      <section className="kpi-grid" aria-label="刷题进度统计">
        <div className="kpi-card">
          <span className="kpi-card__label">题库总规模</span>
          <strong className="kpi-card__val mono">{dataset.summary.totalQuestions}</strong>
          <span className="kpi-card__sub">
            {dataset.summary.totalPapers} 套卷 · 选 {mcqTotal} · 填 {blankTotal} · 解 {openTotal}
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">已练习进度</span>
          <strong className="kpi-card__val mono">
            {stats.doneCount} / {dataset.summary.totalQuestions}
          </strong>
          <span className="kpi-card__sub">
            完成率 {Math.round((stats.doneCount / Math.max(1, dataset.summary.totalQuestions)) * 100)}%
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">客观题正确率</span>
          <strong className="kpi-card__val mono">
            {stats.accuracyPct !== null ? `${stats.accuracyPct}%` : '—'}
          </strong>
          <span className="kpi-card__sub">
            已判 {stats.objSubmitted} 题 · 答对 {stats.objCorrect} 题
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">错题与待复习</span>
          <strong className="kpi-card__val mono">{stats.wrongCount}</strong>
          <span className="kpi-card__sub">
            SRS 到期 {stats.srsDueCount} 题 · 收藏 {stats.bookmarkCount} 题
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">高亮原文截图</span>
          <strong className="kpi-card__val mono">{dataset.summary.totalEvidenceImages}</strong>
          <span className="kpi-card__sub">
            含主稿 9 图、84 术语符号图与 {dataset.summary.uniqueDocsCited} 篇文献
          </span>
        </div>
      </section>

      {/* Collapsible Accuracy Trend Chart */}
      {showTrend && (
        <section className="panel trend-panel">
          <div className="trend-panel__head">
            <span className="trend-panel__title">历次交卷正确率走势</span>
            <span className="mono trend-panel__meta">
              {recentSubmissions.length > 0 ? `最近 ${recentSubmissions.length} 次交卷记录` : '交卷后自动绘制走势'}
            </span>
          </div>
          {recentSubmissions.length > 0 ? (
            <svg className="trend-svg" viewBox="0 0 560 92" role="img" aria-label="历史交卷正确率折线图">
              <line x1="28" y1="16" x2="544" y2="16" stroke="var(--color-border)" strokeDasharray="3 3" />
              <line x1="28" y1="46" x2="544" y2="46" stroke="var(--color-border)" strokeDasharray="3 3" />
              <line x1="28" y1="76" x2="544" y2="76" stroke="var(--color-border)" />
              <text x="4" y="20" className="trend-axis mono">
                100
              </text>
              <text x="10" y="50" className="trend-axis mono">
                50
              </text>
              <text x="16" y="80" className="trend-axis mono">
                0
              </text>
              {recentSubmissions.length > 1 && (
                <polyline
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="2"
                  points={recentSubmissions
                    .map((s, i) => {
                      const x = 42 + (i * 488) / Math.max(1, recentSubmissions.length - 1);
                      const y = 76 - (s.accuracyPct / 100) * 60;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
              )}
              {recentSubmissions.map((s, i) => {
                const x =
                  recentSubmissions.length === 1
                    ? 286
                    : 42 + (i * 488) / Math.max(1, recentSubmissions.length - 1);
                const y = 76 - (s.accuracyPct / 100) * 60;
                return (
                  <g key={s.id}>
                    <circle cx={x} cy={y} r="4" fill="var(--color-accent)" />
                    <text x={x} y={y - 8} textAnchor="middle" className="trend-val mono">
                      {s.paperCode}:{s.accuracyPct}%
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <p className="section-hint">完成任意一轮刷题并点击右侧答题卡“结算并记入正确率”即可生成曲线。</p>
          )}
        </section>
      )}

      {/* DS-style Underline Sub-tabs + Mode Segmented Control */}
      <div className="subtabs-bar">
        <ScrollStrip role="tablist" ariaLabel="刷题入口模式" className="underline-tabs-strip">
          {(
            [
              { id: 'papers', label: '按套卷刷题', count: dataset.papers.length },
              { id: 'custom', label: '自由组卷冲刺', count: customIds.length || null },
              { id: 'srs', label: 'SRS 复习', count: stats.srsDueCount },
              { id: 'wrong', label: '错题本', count: stats.wrongCount },
              { id: 'bookmarks', label: '收藏夹', count: stats.bookmarkCount },
              { id: 'search', label: '全库检索', count: dataset.summary.totalQuestions },
            ] as Array<{ id: BankTab; label: string; count: number | null }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className="underline-tab"
              onClick={() => {
                setTab(t.id);
                setAdhocIds(null);
                setCurrentIdx(0);
              }}
            >
              <span>{t.label}</span>
              {t.count !== null && <span className="underline-tab__count num">{t.count}</span>}
            </button>
          ))}
        </ScrollStrip>

        {tab !== 'search' && (
          <div className="segmented" role="group" aria-label="判分模式">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={mode === 'instant'}
              onClick={() => setMode('instant')}
            >
              即时判分
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={mode === 'exam'}
              onClick={() => setMode('exam')}
            >
              整卷模考
            </button>
          </div>
        )}
      </div>

      {/* Paper Picker Bar */}
      {tab === 'papers' && (
        <div className="paper-picker-bar">
          <div className="paper-picker-nav">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={activePaperIndex <= 0}
              onClick={() => {
                if (activePaperIndex > 0) {
                  setActivePaperId(dataset.papers[activePaperIndex - 1].id);
                  setAdhocIds(null);
                  setCurrentIdx(0);
                }
              }}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>上一套</span>
            </button>

            <div className="paper-picker-bar__combo">
              <PaperCombobox
                papers={dataset.papers}
                selectedPaperId={activePaper?.id ?? 1}
                paperRounds={practice.paperRounds}
                onSelectPaper={(id) => {
                  setActivePaperId(id);
                  setAdhocIds(null);
                  setCurrentIdx(0);
                }}
              />
            </div>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={activePaperIndex >= dataset.papers.length - 1}
              onClick={() => {
                if (activePaperIndex < dataset.papers.length - 1) {
                  setActivePaperId(dataset.papers[activePaperIndex + 1].id);
                  setAdhocIds(null);
                  setCurrentIdx(0);
                }
              }}
            >
              <span>下一套</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setShowShelfGrid((v) => !v)}
          >
            <Layers size={14} aria-hidden="true" />
            <span>
              {showShelfGrid
                ? `收起 ${dataset.papers.length} 卷卡片网格`
                : `展开 ${dataset.papers.length} 卷卡片网格`}
            </span>
          </button>
        </div>
      )}

      {/* Collapsible Paper Grid Shelf */}
      {tab === 'papers' && showShelfGrid && (
        <section className="panel paper-shelf" aria-label="论文、代码与参考文献题库网格">
          <div className="paper-shelf__head">
            <div className="chip-row" role="tablist">
              {(
                [
                  { id: 'manuscript', label: `主论文与九图 (${dataset.summary.manuscriptPaperCount})` },
                  { id: 'terminology', label: `术语与符号图 (${terminologyPaperCount})` },
                  { id: 'code', label: `仿真与 R 代码 (${codePaperCount})` },
                  { id: 'reference', label: `参考文献 (${dataset.summary.referencePaperCount})` },
                  { id: 'all', label: `全部 (${dataset.summary.totalPapers})` },
                ] as Array<{ id: 'all' | PaperGroup; label: string }>
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  aria-selected={paperScope === sc.id}
                  className={paperScope === sc.id ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                  onClick={() => setPaperScope(sc.id)}
                >
                  {sc.label}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="paper-filter-input"
              placeholder="筛选卷名、文件名、作者或关键词…"
              value={paperQuery}
              onChange={(e) => setPaperQuery(e.target.value)}
            />
          </div>
          <div className="paper-grid-scroll">
            <div className="paper-grid">
              {filteredPaperCards.map((paper) => {
                const pqs = dataset.questions.filter((q) => q.paperId === paper.id);
                const done = pqs.filter((q) => practice.doneKeys[q.id]).length;
                const pct = Math.round((done / Math.max(1, pqs.length)) * 100);
                const active = paper.id === activePaper?.id;
                return (
                  <button
                    key={paper.id}
                    type="button"
                    className={active ? 'paper-card paper-card--active' : 'paper-card'}
                    onClick={() => {
                      setActivePaperId(paper.id);
                      setAdhocIds(null);
                      setCurrentIdx(0);
                      setShowShelfGrid(false);
                    }}
                  >
                    <div className="paper-card__top">
                      <span className="paper-card__code mono">{paper.code}</span>
                      <span className="paper-card__track">{paper.authors}</span>
                    </div>
                    <strong className="paper-card__title">{paper.title}</strong>
                    <p className="paper-card__sub">{paper.subtitle}</p>
                    <div className="paper-card__foot">
                      <span className="mono">
                        {done}/{paper.questionCount} 题
                      </span>
                      <span className="mono">{pct}%</span>
                    </div>
                    <div className="paper-card__bar">
                      <div className="paper-card__fill" style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Custom Sprint Builder */}
      {tab === 'custom' && (
        <section className="panel paper-shelf">
          <div className="paper-shelf__head">
            <div className="btn-group">
              {(
                [
                  { id: 'all', label: `全库 ${dataset.papers.length} 卷` },
                  { id: 'manuscript', label: `主论文与九图 ${dataset.summary.manuscriptPaperCount} 卷` },
                  { id: 'terminology', label: `术语与符号图 ${terminologyPaperCount} 卷` },
                  { id: 'code', label: `仿真与 R 代码 ${codePaperCount} 卷` },
                  { id: 'reference', label: `参考文献 ${dataset.summary.referencePaperCount} 卷` },
                ] as Array<{ id: 'all' | PaperGroup; label: string }>
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={customGroup === g.id ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                  onClick={() => {
                    setCustomGroup(g.id);
                    generateCustomSprint(g.id, customObjectiveOnly, customCount);
                  }}
                >
                  {g.label}
                </button>
              ))}
              <ToggleSwitch
                checked={customObjectiveOnly}
                onChange={(v) => {
                  setCustomObjectiveOnly(v);
                  generateCustomSprint(customGroup, v, customCount);
                }}
                label="仅选择与填空"
              />
              {[10, 20, 30, 0].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  className={customCount === cnt ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                  onClick={() => {
                    setCustomCount(cnt);
                    generateCustomSprint(customGroup, customObjectiveOnly, cnt);
                  }}
                >
                  {cnt === 0 ? '全部' : `${cnt} 题`}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => generateCustomSprint()}
            >
              <Shuffle size={14} aria-hidden="true" />
              <span>重新随机组卷</span>
            </button>
          </div>
        </section>
      )}

      {/* Exam Mode Countdown Timer */}
      {tab !== 'search' && mode === 'exam' && (
        <div className="exam-timer-bar" role="region" aria-label="整卷模考计时器">
          <div className="exam-timer-bar__left">
            <Timer size={16} aria-hidden="true" />
            <strong>整卷模考倒计时</strong>
            <span
              className={
                timerRemainingSec <= 300
                  ? 'exam-timer-readout exam-timer-readout--warn num'
                  : 'exam-timer-readout num'
              }
            >
              {formatCountdown(timerRemainingSec)}
            </span>
          </div>
          <div className="btn-group">
            <select
              className="select-input"
              aria-label="选择模考时长"
              value={timerDurationMin}
              disabled={timerRunning}
              onChange={(e) => {
                const mins = Number(e.target.value);
                setTimerDurationMin(mins);
                setTimerRemainingSec(mins * 60);
              }}
            >
              {[30, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} 分钟
                </option>
              ))}
            </select>
            <button
              type="button"
              className={timerRunning ? 'btn btn--secondary btn--sm' : 'btn btn--primary btn--sm'}
              onClick={() => setTimerRunning((r) => !r)}
            >
              {timerRunning ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              <span>{timerRunning ? '暂停' : '开始计时'}</span>
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setTimerRunning(false);
                setTimerRemainingSec(timerDurationMin * 60);
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>重置</span>
            </button>
          </div>
        </div>
      )}

      {/* Type Filter Bar & Switches */}
      {tab !== 'search' && (
        <div className="type-filter-bar">
          <ScrollStrip role="group" ariaLabel="按题型筛选" className="type-filter-bar__strip">
            {(['ALL', '单选题', '多选题', '代码填空题', '证明推导题', '文献分析题'] as const).map(
              (t) => {
                const cnt =
                  t === 'ALL' ? baseQueue.length : baseQueue.filter((q) => q.type === t).length;
                return (
                  <button
                    key={t}
                    type="button"
                    className={typeFilter === t ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                    onClick={() => {
                      setTypeFilter(t);
                      setCurrentIdx(0);
                    }}
                  >
                    <span>{t === 'ALL' ? '全部题型' : t}</span>
                    <span className="chip__count num">{cnt}</span>
                  </button>
                );
              },
            )}
            <select
              className="select-input"
              aria-label="按难度筛选"
              value={diffFilter}
              onChange={(e) => {
                setDiffFilter(e.target.value as 'ALL' | '基础' | '进阶' | '困难');
                setCurrentIdx(0);
              }}
            >
              <option value="ALL">全部难度</option>
              <option value="基础">基础</option>
              <option value="进阶">进阶</option>
              <option value="困难">困难</option>
            </select>
          </ScrollStrip>

          <div className="type-filter-bar__right">
            <ToggleSwitch
              id="sat-shuffle-switch"
              checked={shuffleOpts}
              onChange={setShuffleOpts}
              label="选项自动乱序"
            />
            <ToggleSwitch
              id="sat-img-switch"
              checked={showImages}
              onChange={setShowImages}
              label="展开高亮截图"
            />
          </div>
        </div>
      )}

      {/* Search Tab View */}
      {tab === 'search' ? (
        <section className="panel paper-shelf">
          <input
            type="search"
            className="search-input"
            placeholder="输入题号、定理名、代码文件名、R 绘图函数或原文关键词，例如：Theorem 3、ca_sim.m、fig6_pareto、primer vector…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <div className="section-hint num">匹配共 {visibleQuestions.length} 题</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {visibleQuestions.map((q) => (
              <div key={q.id} className="role-card role-card--question">
                <div className="role-card__meta">
                  <div className="badge-row">
                    <span className="badge badge--ink mono">{q.id}</span>
                    <span className="badge badge--accent mono">{q.paperCode}</span>
                    <span className="badge">{q.type}</span>
                    <span className="badge">{q.difficulty}</span>
                    <span className="badge">{q.moduleTag}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary btn--xs"
                    onClick={() => {
                      setTab('papers');
                      setActivePaperId(q.paperId);
                      setTypeFilter('ALL');
                      setDiffFilter('ALL');
                      setAdhocIds(null);
                      const pqs = dataset.questions.filter((item) => item.paperId === q.paperId);
                      const idx = pqs.findIndex((item) => item.id === q.id);
                      setCurrentIdx(Math.max(0, idx));
                    }}
                  >
                    单题卡片刷此题
                  </button>
                </div>
                <strong>
                  <RichMathMarkdown content={q.title} inline />
                </strong>
                <RichMathMarkdown content={q.stemMarkdown} />
              </div>
            ))}
          </div>
        </section>
      ) : visibleQuestions.length === 0 || !currentQ ? (
        <div className="panel empty-state">
          <p>
            {tab === 'wrong'
              ? '当前错题本为空，继续保持。'
              : tab === 'bookmarks'
                ? '尚未收藏任何题目。'
                : tab === 'srs'
                  ? '今日到期的 SRS 复习题已全部完成。'
                  : '当前筛选条件下没有匹配题目。'}
          </p>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              setTab('papers');
              setTypeFilter('ALL');
              setDiffFilter('ALL');
              setAdhocIds(null);
            }}
          >
            返回按套卷刷题
          </button>
        </div>
      ) : (
        /* DS-Exam-Studio Two-Column Single-Question Quiz Workbench */
        <div className="quiz-layout">
          <section className="quiz-main" aria-label="当前刷题作答区">
            {/* Capture Region: Header + Question + Figure + Options / Code Blanks / My Draft (STRICTLY NO EXPLANATION OR ANSWER REVEAL) */}
            <div
              ref={captureRef}
              className={
                capturingScreenshot
                  ? 'quiz-capture-zone quiz-capture-zone--active'
                  : 'quiz-capture-zone'
              }
            >
              <header className="quiz-card-head">
                <div className="badge-row">
                  {adhocIds && <span className="badge badge--warning">错题定向重刷</span>}
                  <span className="badge badge--ink mono">{currentQ.id}</span>
                  <span className="badge badge--accent mono">{currentQ.paperCode}</span>
                  <span className="badge num">第 {activeRound} 轮</span>
                  <span className="badge">{currentQ.type}</span>
                  <span className="badge">{currentQ.difficulty}</span>
                  <span className="badge">{currentQ.moduleTag}</span>
                  {currentQPaper && <span className="badge">{currentQPaper.authors}</span>}
                </div>

                <div className="btn-group" data-capture-ignore="true">
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    disabled={capturingScreenshot}
                    title="截取当前题目、选项与个人作答（不含解析），直接复制到剪贴板"
                    onClick={handleCopyQuestionScreenshot}
                  >
                    <Camera size={14} aria-hidden="true" />
                    <span>{capturingScreenshot ? '截图中…' : '截图复制'}</span>
                  </button>
                  <button
                    type="button"
                    className={
                      practice.bookmarkedKeys[currentQ.id] ? 'icon-btn icon-btn--active' : 'icon-btn'
                    }
                    aria-pressed={Boolean(practice.bookmarkedKeys[currentQ.id])}
                    title={practice.bookmarkedKeys[currentQ.id] ? '取消收藏' : '收藏此题'}
                    onClick={() =>
                      onChangePractice((prev) => ({
                        ...prev,
                        bookmarkedKeys: {
                          ...prev.bookmarkedKeys,
                          [currentQ.id]: !prev.bookmarkedKeys[currentQ.id],
                        },
                      }))
                    }
                  >
                    <Star
                      size={16}
                      fill={practice.bookmarkedKeys[currentQ.id] ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="重做此题"
                    onClick={handleRedoCurrent}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                  </button>
                </div>
              </header>

              {/* Original Question Card */}
              <div className="role-card role-card--question">
                <div className="role-card__meta">
                  <div className="badge-row">
                    <span className="badge badge--ink num">
                      原题 · 第 {currentIdx + 1} / {visibleQuestions.length} 题
                    </span>
                    {isMcq(currentQ) && (
                      <span className="badge">
                        <Shuffle size={12} aria-hidden="true" />
                        {shuffledBundle?.isShuffled ? '选项已自动乱序' : '原题选项顺序'}
                      </span>
                    )}
                    {isCodeBlank(currentQ) && (
                      <span className="badge mono">{currentQ.blanks?.length || 0} 处关键填空</span>
                    )}
                  </div>
                  <span className="kbd-tip" data-capture-ignore="true">
                    {isCodeBlank(currentQ)
                      ? '快捷键：Enter 跳至下一空或判分 · ← / → 切题'
                      : '快捷键：A–D / 1–4 作答 · ← / → 切题'}
                  </span>
                </div>

                <h2 className="q-card__title">
                  <RichMathMarkdown content={currentQ.title} inline />
                </h2>
                <div className="q-card__stem">
                  <RichMathMarkdown content={currentQ.stemMarkdown} />
                </div>

                {/* Embedded Question Figure for Figure, Terminology & R-Plotting Questions */}
                {currentQ.questionFigure && (
                  <figure className="q-figure-box">
                    <button
                      type="button"
                      className="q-figure-btn"
                      onClick={() => {
                        const qf = currentQ.questionFigure!;
                        const firstEv = currentQ.evidence[0];
                        onZoomEvidence({
                          sourceKind: firstEv?.sourceKind || currentQPaper?.group || 'manuscript',
                          docCode: firstEv?.docCode || currentQ.paperCode,
                          docTitle: firstEv?.docTitle || qf.caption,
                          page: firstEv?.page || 1,
                          totalPages: firstEv?.totalPages || 52,
                          section: firstEv?.section || currentQ.sectionTag,
                          quote: firstEv?.quote || qf.caption,
                          whyRelevant: firstEv?.whyRelevant || currentQ.title,
                          imageUrl: qf.imageUrl,
                          imageWidth: qf.imageWidth,
                          imageHeight: qf.imageHeight,
                        });
                      }}
                      aria-label={`放大查看插图：${currentQ.questionFigure.caption}`}
                    >
                      <EncryptedImage
                        src={currentQ.questionFigure.imageUrl}
                        alt={currentQ.questionFigure.caption}
                        width={currentQ.questionFigure.imageWidth || undefined}
                        height={currentQ.questionFigure.imageHeight || undefined}
                        eager
                        fetchPriority="high"
                        className="q-figure-img"
                      />
                      <span className="evidence-figure__zoom" data-capture-ignore="true">
                        <Maximize2 size={13} aria-hidden="true" />
                        <span>点击放大查看高清插图</span>
                      </span>
                    </button>
                    <div className="q-figure-foot">
                      <figcaption className="q-figure-cap">
                        <RichMathMarkdown content={currentQ.questionFigure.caption} inline />
                      </figcaption>
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        data-capture-ignore="true"
                        onClick={() => {
                          const qf = currentQ.questionFigure!;
                          const firstEv = currentQ.evidence[0];
                          const fname = buildEvidenceDownloadName(
                            qf.imageUrl,
                            firstEv?.docCode || currentQ.paperCode,
                            firstEv?.page,
                          );
                          void downloadDecryptedEvidenceImage(qf.imageUrl, fname).then(() =>
                            flashToast(`已下载高清原图 ${fname}`),
                          );
                        }}
                      >
                        <Download size={12} aria-hidden="true" />
                        <span>下载原图</span>
                      </button>
                    </div>
                  </figure>
                )}
              </div>

              {/* MCQ Options (Inside Capture Zone: shows ONLY options + user selection when capturing) */}
              {isMcq(currentQ) && shuffledBundle && mcqState && (
                <div className="option-list" role="group" aria-label="题目选项">
                  {shuffledBundle.entries.map((entry) => {
                    const isChosen = mcqState.picked.includes(entry.originalKey);
                    const isRightOpt = currentQ.answerKeys.includes(entry.originalKey);
                    const visualGraded = mcqState.showGraded && !capturingScreenshot;
                    let cls = 'option-card';
                    if (visualGraded && isRightOpt) cls += ' option-card--correct';
                    else if (visualGraded && isChosen && !isRightOpt) cls += ' option-card--wrong';
                    else if (isChosen) cls += ' option-card--selected';

                    return (
                      <button
                        key={entry.displayKey}
                        type="button"
                        className={cls}
                        disabled={isLockedInstant}
                        aria-pressed={isChosen}
                        onClick={() => handleSelectOption(currentQ, entry.originalKey)}
                      >
                        <span className="option-card__bubble">{entry.displayKey}</span>
                        <span className="option-card__text">
                          <RichMathMarkdown content={entry.item.text} inline />
                        </span>
                        {capturingScreenshot && isChosen && (
                          <span className="option-card__picked-tag">我的作答</span>
                        )}
                        {visualGraded && isRightOpt && (
                          <span className="option-card__status option-card__status--ok">
                            <CheckCircle2 size={18} aria-hidden="true" />
                          </span>
                        )}
                        {visualGraded && isChosen && !isRightOpt && (
                          <span className="option-card__status option-card__status--err">
                            <XCircle size={18} aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {capturingScreenshot && (
                    <div className="capture-answer-strip">
                      <strong>我的作答：</strong>
                      <span className="capture-answer-chip mono">
                        {mcqState.displayPickedKeys ? `已选 ${mcqState.displayPickedKeys}` : '尚未选择'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Code Fill-in-the-Blank Block (Inside Capture Zone: hides grading/answers when capturing) */}
              {isCodeBlank(currentQ) && blankState && currentQ.codeSnippet && currentQ.blanks && (
                <CodeFillBlankBlock
                  questionId={currentQ.id}
                  snippet={currentQ.codeSnippet}
                  blanks={currentQ.blanks}
                  values={blankState.values}
                  grade={blankState.grade}
                  submitted={blankState.submitted}
                  showGraded={blankState.showGraded}
                  locked={isLockedInstant}
                  capturing={capturingScreenshot}
                  mode={mode}
                  onChangeBlank={(blankId, value) => handleChangeBlank(currentQ, blankId, value)}
                  onSubmit={() => handleSubmitSingleBlank(currentQ)}
                  onRedo={handleRedoCurrent}
                  onRevealAnswer={() =>
                    setRevealedKeys((prev) => ({ ...prev, [currentQ.id]: true }))
                  }
                />
              )}

              {/* Open / Proof Draft Area (Inside Capture Zone: expands to full non-clipping text when capturing) */}
              {!isObjective(currentQ) && (
                <div className="practice-draft-wrap">
                  <div className="practice-draft-head" data-capture-ignore="true">
                    <span className="section-hint">推导与分析草稿区 · 自动保存于本地</span>
                    {practice.selfRatings[currentQ.id] === 'mastered' ? (
                      <span className="badge badge--success">✓ 已掌握</span>
                    ) : practice.selfRatings[currentQ.id] === 'fuzzy' ? (
                      <span className="badge badge--warning">~ 有点模糊</span>
                    ) : practice.selfRatings[currentQ.id] === 'missed' ? (
                      <span className="badge badge--error">✕ 不会，已入错题</span>
                    ) : null}
                  </div>

                  {capturingScreenshot ? (
                    <div className="capture-draft-box">
                      <div className="capture-draft-box__head">我的作答</div>
                      <div className="capture-draft-box__body">
                        {practice.selfDrafts[currentQ.id]?.trim()
                          ? practice.selfDrafts[currentQ.id]
                          : '暂未填写作答草稿'}
                      </div>
                    </div>
                  ) : (
                    <textarea
                      className="textarea"
                      rows={4}
                      placeholder="在此梳理核心推导步骤、Lyapunov 函数结构、不等式放缩、图表规律或文献对比要点…"
                      value={practice.selfDrafts[currentQ.id] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        onChangePractice((prev) => ({
                          ...prev,
                          selfDrafts: { ...prev.selfDrafts, [currentQ.id]: val },
                        }));
                      }}
                    />
                  )}
                </div>
              )}
            </div>

            {/* ===== BELOW THIS LINE: STRICTLY EXCLUDED FROM SCREENSHOTS ===== */}

            {/* MCQ Submission, Lock Bar & Explanation */}
            {isMcq(currentQ) && shuffledBundle && mcqState && (
              <div className="quiz-answer-zone">
                {currentQ.type === '多选题' && mode === 'instant' && !mcqState.submitted && (
                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      disabled={mcqState.picked.length === 0}
                      onClick={() => handleSubmitSingleMcq(currentQ)}
                    >
                      提交多选题判分
                    </button>
                    <span className="section-hint">多选题请勾选全部正确项后点击判分</span>
                  </div>
                )}

                {isLockedInstant && (
                  <div className="option-lock-bar" role="status">
                    <span className={mcqState.isCorrect ? 'badge badge--success' : 'badge badge--error'}>
                      {mcqState.isCorrect
                        ? `已判正确锁定 · 选 ${mcqState.displayPickedKeys}`
                        : `已判错锁定 · 选 ${mcqState.displayPickedKeys} · 正确 ${mcqState.displayAnswerKeys}`}
                    </span>
                    <button type="button" className="btn btn--ghost btn--xs" onClick={handleRedoCurrent}>
                      <RotateCcw size={13} aria-hidden="true" />
                      <span>重做并乱序</span>
                    </button>
                  </div>
                )}

                {!mcqState.showGraded && (
                  <div>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() =>
                        setRevealedKeys((prev) => ({ ...prev, [currentQ.id]: true }))
                      }
                    >
                      <Eye size={14} aria-hidden="true" />
                      <span>提前查看答案与解析</span>
                    </button>
                  </div>
                )}

                {mcqState.showGraded && (
                  <div className="role-card role-card--answer">
                    <div className="role-card__meta">
                      <span className="badge badge--success">标准答案与精讲解析</span>
                      <span className="badge badge--success mono">
                        当前正确项 {mcqState.displayAnswerKeys}
                        {shuffledBundle.isShuffled ? ` · 原卷 ${currentQ.answerKeys.join('')}` : ''}
                      </span>
                    </div>
                    <RichMathMarkdown content={mcqState.remappedAnswerMd} />
                  </div>
                )}
              </div>
            )}

            {/* Code Blank Explanation */}
            {isCodeBlank(currentQ) && blankState && blankState.showGraded && (
              <div className="role-card role-card--answer">
                <div className="role-card__meta">
                  <span className="badge badge--success">代码填空解析与理论对应</span>
                </div>
                <RichMathMarkdown content={currentQ.answerMarkdown} />
              </div>
            )}

            {/* Open / Proof Reveal & Self-Rating & Explanation */}
            {!isObjective(currentQ) && (
              <div className="quiz-answer-zone">
                <div className="practice-draft-actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() =>
                      setRevealedKeys((prev) => ({
                        ...prev,
                        [currentQ.id]: !prev[currentQ.id],
                      }))
                    }
                  >
                    {revealedKeys[currentQ.id] ? (
                      <EyeOff size={14} aria-hidden="true" />
                    ) : (
                      <Eye size={14} aria-hidden="true" />
                    )}
                    <span>{revealedKeys[currentQ.id] ? '收起标准答案与推导' : '查看标准答案与推导'}</span>
                  </button>

                  <div className="btn-group">
                    {(
                      [
                        { id: 'mastered', label: '已掌握' },
                        { id: 'fuzzy', label: '有点模糊' },
                        { id: 'missed', label: '不会，加入错题' },
                      ] as Array<{ id: SelfRating; label: string }>
                    ).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        className={
                          practice.selfRatings[currentQ.id] === g.id
                            ? 'chip chip--active chip--sm'
                            : 'chip chip--sm'
                        }
                        onClick={() => handleRateOpen(currentQ, g.id)}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                {revealedKeys[currentQ.id] && (
                  <div className="role-card role-card--answer">
                    <div className="role-card__meta">
                      <span className="badge badge--success">标准答案与完整推导</span>
                    </div>
                    <RichMathMarkdown content={currentQ.answerMarkdown} />
                  </div>
                )}
              </div>
            )}

            {/* Utility Row: Screenshot + Note + Copy Prompt */}
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                disabled={capturingScreenshot}
                onClick={handleCopyQuestionScreenshot}
              >
                <Camera size={13} aria-hidden="true" />
                <span>{capturingScreenshot ? '正在生成截图…' : '截图题目与作答（不含解析）'}</span>
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() =>
                  setOpenNotes((prev) => ({ ...prev, [currentQ.id]: !prev[currentQ.id] }))
                }
              >
                <Bookmark size={13} aria-hidden="true" />
                <span>
                  {openNotes[currentQ.id]
                    ? '收起批注笔记'
                    : practice.selfNotes[currentQ.id]
                      ? '编辑我的批注'
                      : '添加批注笔记'}
                </span>
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() => void handleCopyPrompt()}
              >
                <Copy size={13} aria-hidden="true" />
                <span>复制 AI 精讲提问词</span>
              </button>
            </div>

            {openNotes[currentQ.id] && (
              <textarea
                className="textarea"
                rows={2}
                placeholder="记录这道题对应的定理关键假设、代码实现细节或易错点…"
                value={practice.selfNotes[currentQ.id] || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onChangePractice((prev) => ({
                    ...prev,
                    selfNotes: { ...prev.selfNotes, [currentQ.id]: val },
                  }));
                }}
              />
            )}

            {/* Encrypted Highlighted PDF Evidence Strip */}
            <EvidenceStrip
              questionId={currentQ.id}
              evidence={currentQ.evidence}
              showImages={showImages}
              eagerFirst
              onZoomImage={onZoomEvidence}
            />

            {/* Collapsible Attempt History */}
            {(practice.attemptHistory[currentQ.id]?.length || 0) > 0 && (
              <div className="history-box">
                <button
                  type="button"
                  className="history-spoiler-btn"
                  aria-expanded={Boolean(showHistoryMap[currentQ.id])}
                  onClick={() =>
                    setShowHistoryMap((prev) => ({
                      ...prev,
                      [currentQ.id]: !prev[currentQ.id],
                    }))
                  }
                >
                  <span className="history-spoiler-btn__left num">
                    <History size={13} aria-hidden="true" />
                    <span>
                      历史作答 {practice.attemptHistory[currentQ.id].length} 次 ·{' '}
                      {showHistoryMap[currentQ.id] ? '点击收起' : '默认折叠防剧透'}
                    </span>
                  </span>
                  {showHistoryMap[currentQ.id] ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {showHistoryMap[currentQ.id] && (
                  <ul className="attempt-list">
                    {practice.attemptHistory[currentQ.id].map((h, i) => (
                      <li key={i} className="attempt-list__row">
                        <span className="attempt-list__time num">
                          {new Date(h.ts).toLocaleTimeString()}
                        </span>
                        <span className="badge badge--xs num">第 {h.round || 1} 轮</span>
                        {h.selected && (
                          <span
                            className={`badge badge--xs ${h.isCorrect ? 'badge--success' : 'badge--error'}`}
                          >
                            原卷 {h.selected.join('')} · {h.isCorrect ? '✓' : '✕'}
                          </span>
                        )}
                        {h.blankSummary && (
                          <span
                            className={`badge badge--xs ${h.isCorrect ? 'badge--success' : 'badge--error'}`}
                          >
                            填空 {h.blankSummary} · {h.isCorrect ? '✓' : '✕'}
                          </span>
                        )}
                        {h.selfRating && (
                          <span className="badge badge--xs">
                            {h.selfRating === 'mastered'
                              ? '已掌握'
                              : h.selfRating === 'fuzzy'
                                ? '有点模糊'
                                : '不会'}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Desktop Prev / Next Footer */}
            <footer className="quiz-nav-footer">
              <button
                type="button"
                className="btn btn--secondary"
                disabled={currentIdx <= 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <span>上一题</span>
              </button>
              <span className="pager-count num">
                {currentIdx + 1} / {visibleQuestions.length}
              </span>
              <button
                type="button"
                className="btn btn--primary"
                disabled={currentIdx >= visibleQuestions.length - 1}
                onClick={() => setCurrentIdx((i) => Math.min(visibleQuestions.length - 1, i + 1))}
              >
                <span>下一题</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </footer>
          </section>

          {/* Desktop Sticky Right Answer Sheet Rail */}
          <aside className="quiz-rail desktop-only-rail" aria-label="题号答题卡">
            {renderAnswerSheet()}
          </aside>

          {/* Mobile Sticky Quiz Bar + Bottom Answer Sheet */}
          <div className="mobile-quiz-bar">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={currentIdx <= 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>上一题</span>
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setMobileSheetOpen(true)}
            >
              <Grid2x2 size={15} aria-hidden="true" />
              <span className="num">
                {currentIdx + 1} / {visibleQuestions.length} · 答题卡
              </span>
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={currentIdx >= visibleQuestions.length - 1}
              onClick={() => setCurrentIdx((i) => Math.min(visibleQuestions.length - 1, i + 1))}
            >
              <span>下一题</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>

          <MobileSheet
            open={mobileSheetOpen}
            title={`答题卡（${visibleQuestions.length} 题）`}
            onClose={() => setMobileSheetOpen(false)}
          >
            {renderAnswerSheet(() => setMobileSheetOpen(false))}
          </MobileSheet>
        </div>
      )}
    </div>
  );
}
