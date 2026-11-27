import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  RefreshCw,
  Send,
  Trash2,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  AlertOctagon,
  ShieldCheck,
  ShoppingCart,
  Activity,
  Bot,
  User as UserIcon,
  ArrowRight,
  Info,
  Clock,
  Layers,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from 'recharts';
import { toast } from 'sonner';
import { aiApi } from '@/services/api';
import { useSettings } from '@/context/SettingsContext';
import { formatCurrency, formatDate, formatNumber, timeAgo } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';

const SUGGESTED_PROMPTS = [
  'Which products need urgent restocking?',
  'What products are likely to run out in the next 7 days?',
  'Identify products with excess inventory.',
  'Give me a summary of my inventory health.',
  'Which products have the highest inventory value?',
  'What should I reorder today?',
  'Analyze my inventory risks.',
  'Show me products with slow-moving stock.',
];

function PriorityBadge({ priority }) {
  if (priority === 'Critical') return <Badge variant="danger">Critical</Badge>;
  if (priority === 'High') return <Badge variant="warning">High</Badge>;
  if (priority === 'Medium') return <Badge variant="info">Medium</Badge>;
  return <Badge variant="default">Low</Badge>;
}

function TrendBadge({ trend }) {
  if (trend === 'Increasing') {
    return (
      <Badge variant="warning">
        <TrendingUp className="h-3 w-3" /> Increasing
      </Badge>
    );
  }
  if (trend === 'Decreasing') {
    return (
      <Badge variant="info">
        <TrendingDown className="h-3 w-3" /> Decreasing
      </Badge>
    );
  }
  if (trend === 'Stable') {
    return (
      <Badge variant="success">
        <Minus className="h-3 w-3" /> Stable
      </Badge>
    );
  }
  return <Badge variant="default">Insufficient Data</Badge>;
}

function FormattedMessage({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={i}>
            {parts.map((part, idx) =>
              part.startsWith('**') && part.endsWith('**') ? (
                <strong key={idx} className="font-semibold text-slate-900">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={idx}>{part}</span>
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

export function AiInsightsPage() {
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const sym = settings.currencySymbol || '₹';

  const initialTab = searchParams.get('tab') || 'chat';
  const [activeTab, setActiveTab] = useState(
    ['chat', 'forecast', 'reorders', 'health'].includes(initialTab) ? initialTab : 'chat'
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [insightsData, setInsightsData] = useState(null);
  const [forecastData, setForecastData] = useState(null);
  const [healthData, setHealthData] = useState(null);
  const [reordersData, setReordersData] = useState(null);

  // Chat state
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  const loadIntelligence = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const params = forceRefresh ? { refresh: 'true' } : undefined;
      const [insRes, fcRes, hlthRes, reoRes] = await Promise.all([
        aiApi.insights(params),
        aiApi.forecast(params),
        aiApi.inventoryHealth(params),
        aiApi.reorderRecommendations(params),
      ]);
      setInsightsData(insRes.data);
      setForecastData(fcRes.data);
      setHealthData(hlthRes.data);
      setReordersData(reoRes.data);
      if (forceRefresh) {
        toast.success('Inventory intelligence refreshed from latest database records.');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadIntelligence(false);
  }, [loadIntelligence]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatLoading]);

  const handleTabChange = (val) => {
    setActiveTab(val);
    setSearchParams({ tab: val }, { replace: true });
  };

  const sendMessage = async (promptText) => {
    const clean = (promptText ?? chatInput).trim();
    if (!clean || chatLoading) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
      timestamp: new Date().toISOString(),
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!promptText) setChatInput('');
    setChatLoading(true);

    try {
      const historyPayload = nextMessages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await aiApi.chat({ message: clean, history: historyPayload });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.data.reply,
          aiMode: res.data.aiMode,
          timestamp: res.data.generatedAt,
        },
      ]);
    } catch (err) {
      toast.error(err.message);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Unable to process your question right now: ${err.message}`,
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const summary = insightsData?.summary || healthData?.summary || {};
  const healthScore = healthData?.score ?? 0;
  const healthStatus = healthData?.status || 'Healthy';
  const reorderList = reordersData?.recommendations || [];
  const totalSuggestedCost = reorderList.reduce((s, r) => s + (r.estimatedReorderCost || 0), 0);
  const aiMode = healthData?.aiMode || insightsData?.aiMode || 'rule-based-fallback';

  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (Math.min(100, Math.max(0, healthScore)) / 100) * ringCircumference;
  const ringStroke = healthScore >= 80 ? '#10B981' : healthScore >= 55 ? '#F59E0B' : '#EF4444';

  return (
    <div className="space-y-6">
      {/* Top Intelligence Gradient Header */}
      <div className="flex flex-col gap-3 rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 p-5 text-white shadow-md shadow-indigo-500/15 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm ring-1 ring-white/25">
              <Sparkles className="h-4.5 w-4.5 text-white" />
            </div>
            <h2 className="text-lg font-bold tracking-tight text-white">
              Inventory Intelligence
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/25">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-pulse" />
              {aiMode === 'gemini' ? 'Gemini AI + Deterministic Math' : 'Rule-Based Engine'}
            </span>
          </div>
          <p className="text-xs text-indigo-100">
            Hybrid forecasting, health scoring, reorder reasoning, and conversational Q&amp;A grounded in live StockFlow records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {insightsData?.generatedAt && (
            <span className="inline-flex items-center gap-1.5 text-xs text-indigo-100">
              <Clock className="h-3.5 w-3.5" />
              Updated {timeAgo(insightsData.generatedAt)}
            </span>
          )}
          <Button
            size="sm"
            className="bg-white text-indigo-700 hover:bg-indigo-50 shadow-sm"
            disabled={refreshing || loading}
            onClick={() => loadIntelligence(true)}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh Analysis'}
          </Button>
        </div>
      </div>

      {/* 4 Colorful Overview Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-5 space-y-2.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-3 w-32" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <Card className="overflow-hidden border-emerald-200/70 bg-gradient-to-br from-white to-emerald-50/40 dark:border-emerald-900/50 dark:from-slate-900 dark:to-emerald-950/30 hover:-translate-y-0.5 hover:shadow-md transition-all">
              <div className="h-1 w-full bg-gradient-to-r from-emerald-400 to-teal-500" />
              <CardContent className="p-5 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-medium text-slate-600">Inventory Health Score</span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-bold tabular-nums text-slate-900">{healthScore}</span>
                    <span className="text-xs text-slate-400">/ 100</span>
                    <Badge
                      variant={
                        healthScore >= 80 ? 'success' : healthScore >= 55 ? 'warning' : 'danger'
                      }
                    >
                      {healthStatus}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Across {summary.totalProducts || 0} active SKUs
                  </p>
                </div>
                <svg className="h-14 w-14 shrink-0 -rotate-90" viewBox="0 0 56 56">
                  <circle cx="28" cy="28" r={ringRadius} fill="none" stroke="#E2E8F0" strokeWidth="5" />
                  <circle
                    cx="28"
                    cy="28"
                    r={ringRadius}
                    fill="none"
                    stroke={ringStroke}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-700 ease-out"
                  />
                </svg>
              </CardContent>
            </Card>

            <Card className="overflow-hidden border-rose-200/70 bg-gradient-to-br from-white to-rose-50/40 dark:border-rose-900/50 dark:from-slate-900 dark:to-rose-950/30 hover:-translate-y-0.5 hover:shadow-md transition-all">
              <div className="h-1 w-full bg-gradient-to-r from-rose-500 to-pink-500" />
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">7-Day Stockout Risk</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-sm">
                    <AlertOctagon className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-rose-600">
                  {formatNumber(summary.stockoutRisk7dCount)}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {summary.outOfStockCount || 0} out of stock · {summary.lowStockCount || 0} low stock
                </p>
              </CardContent>
            </Card>

            <Card className="overflow-hidden border-amber-200/70 bg-gradient-to-br from-white to-amber-50/40 dark:border-amber-900/50 dark:from-slate-900 dark:to-amber-950/30 hover:-translate-y-0.5 hover:shadow-md transition-all">
              <div className="h-1 w-full bg-gradient-to-r from-amber-400 to-orange-500" />
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Overstock &amp; Slow-Moving</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm">
                    <Layers className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-amber-700">
                  {formatNumber((summary.overstockedCount || 0) + (summary.slowMovingCount || 0))}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {summary.slowMovingCount || 0} no 30d sales · {summary.overstockedCount || 0} overstocked
                </p>
              </CardContent>
            </Card>

            <Card className="overflow-hidden border-indigo-200/70 bg-gradient-to-br from-white to-indigo-50/40 dark:border-indigo-900/50 dark:from-slate-900 dark:to-indigo-950/30 hover:-translate-y-0.5 hover:shadow-md transition-all">
              <div className="h-1 w-full bg-gradient-to-r from-indigo-500 to-violet-600" />
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Suggested Reorders</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
                    <ShoppingCart className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold tabular-nums text-indigo-600">
                  {formatNumber(reorderList.length)}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Est. restock value: {formatCurrency(totalSuggestedCost, sym)}
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* 4 AI Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="chat">
            <Bot className="mr-1.5 h-3.5 w-3.5 text-violet-600" />
            AI Inventory Assistant
          </TabsTrigger>
          <TabsTrigger value="forecast">
            <Activity className="mr-1.5 h-3.5 w-3.5 text-indigo-600" />
            Demand Forecast
          </TabsTrigger>
          <TabsTrigger value="reorders">
            <ShoppingCart className="mr-1.5 h-3.5 w-3.5 text-amber-600" />
            Reorder Recommendations ({reorderList.length})
          </TabsTrigger>
          <TabsTrigger value="health">
            <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
            Inventory Health
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: AI CHAT ASSISTANT */}
        <TabsContent value="chat">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-8 flex flex-col h-[560px]">
              <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 py-3.5 space-y-0">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600 text-white">
                    <Sparkles className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <CardTitle>AI Inventory Assistant</CardTitle>
                    <CardDescription>
                      Advisory Q&amp;A connected to live StockFlow database (read-only)
                    </CardDescription>
                  </div>
                </div>
                {messages.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setMessages([])}
                    className="text-slate-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear chat
                  </Button>
                )}
              </CardHeader>

              {/* Message Feed */}
              <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center px-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600 ring-1 ring-violet-200/70">
                      <Bot className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-slate-900">
                      Ask anything about your inventory
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-slate-500">
                      I analyze your live stock quantities, historical movements, valuations, and reorder thresholds to give grounded answers.
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2 max-w-xl">
                      {SUGGESTED_PROMPTS.slice(0, 4).map((prompt) => (
                        <button
                          key={prompt}
                          onClick={() => sendMessage(prompt)}
                          className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-violet-300 hover:bg-violet-50/70 hover:text-violet-800"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        {msg.role === 'assistant' && (
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 mt-0.5">
                            <Bot className="h-4 w-4" />
                          </div>
                        )}
                        <div
                          className={`max-w-[85%] rounded-xl px-4 py-3 ${
                            msg.role === 'user'
                              ? 'bg-indigo-600 text-white'
                              : msg.isError
                              ? 'border border-rose-200 bg-rose-50 text-rose-800'
                              : 'border border-slate-200 bg-slate-50/70 text-slate-800'
                          }`}
                        >
                          {msg.role === 'user' ? (
                            <p className="text-[13px]">{msg.content}</p>
                          ) : (
                            <FormattedMessage text={msg.content} />
                          )}
                          {msg.role === 'assistant' && !msg.isError && (
                            <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-400">
                              <span>
                                {msg.aiMode === 'gemini' ? 'Gemini AI' : 'Rule-based engine'}
                              </span>
                              <span>·</span>
                              <span>Advisory only</span>
                            </div>
                          )}
                        </div>
                        {msg.role === 'user' && (
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700 mt-0.5">
                            <UserIcon className="h-4 w-4" />
                          </div>
                        )}
                      </div>
                    ))}
                    {chatLoading && (
                      <div className="flex items-start gap-3">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                          <Bot className="h-4 w-4" />
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 animate-bounce rounded-full bg-violet-500" />
                            Analyzing live inventory data...
                          </span>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </>
                )}
              </CardContent>

              {/* Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="flex items-center gap-2 border-t border-slate-100 p-3.5"
              >
                <Input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask about stockouts, reorder quantities, slow-moving items..."
                  disabled={chatLoading}
                />
                <Button
                  type="submit"
                  variant="ai"
                  disabled={chatLoading || chatInput.trim().length < 2}
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </Button>
              </form>
            </Card>

            {/* Right Sidebar: Suggested Prompts + Key Insights */}
            <div className="lg:col-span-4 space-y-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle>Suggested Questions</CardTitle>
                  <CardDescription>Click any prompt to query live data</CardDescription>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      disabled={chatLoading}
                      onClick={() => sendMessage(prompt)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/50 px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:border-violet-300 hover:bg-violet-50/60 hover:text-violet-900 disabled:opacity-50"
                    >
                      <span className="pr-2">{prompt}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </button>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle>Live Key Insights</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {(insightsData?.insights || []).slice(0, 3).map((ins) => (
                    <div
                      key={ins.id}
                      className="rounded-lg border border-slate-200/80 bg-white p-3 text-xs space-y-1"
                    >
                      <div className="font-semibold text-slate-900">{ins.title}</div>
                      <p className="text-[11px] text-slate-500">{ins.description}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: DEMAND FORECASTING */}
        <TabsContent value="forecast" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Historical Consumption vs 7-Day Forecast</CardTitle>
                  <CardDescription>
                    Past 14 days actual stock-out units compared against projected 7-day daily demand
                  </CardDescription>
                </div>
                <Badge variant="outline">
                  {summary.reliableForecastCount || 0} / {summary.totalProducts || 0} SKUs with sufficient history
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-72 w-full" />
              ) : (forecastData?.series || []).length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No stock movement history available for forecasting yet.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={forecastData.series} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#7C3AED" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                      <RechartsTooltip
                        contentStyle={{ fontSize: '12px', borderRadius: '10px', borderColor: '#E2E8F0' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Area
                        type="monotone"
                        dataKey="actualDemand"
                        name="Actual Stock-Out (Units)"
                        stroke="#4F46E5"
                        strokeWidth={2}
                        fill="url(#actualGrad)"
                        connectNulls={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="forecastDemand"
                        name="Projected Daily Demand"
                        stroke="#7C3AED"
                        strokeDasharray="5 5"
                        strokeWidth={2}
                        fill="url(#forecastGrad)"
                        connectNulls={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Reliability Notice */}
          <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/50 px-4 py-3 text-xs text-indigo-900">
            <Info className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" />
            <span>
              Forecasts require at least 2 stock-out events or 5+ units sold within 30 days. Products with fewer movements are transparently flagged as{' '}
              <strong>Insufficient Data</strong> rather than fabricating predictions.
            </span>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Stock</TableHead>
                    <TableHead>Avg Daily Demand</TableHead>
                    <TableHead>7D / 30D Forecast</TableHead>
                    <TableHead>Est. Depletion</TableHead>
                    <TableHead>Trend</TableHead>
                    <TableHead>Confidence &amp; Data Note</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(forecastData?.products || []).map((p) => (
                    <TableRow key={p.productId}>
                      <TableCell>
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="font-mono text-[11px] text-slate-400">{p.sku}</div>
                      </TableCell>
                      <TableCell className="tabular-nums font-medium">
                        {p.currentStock} {p.unit}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {p.avgDailyDemand > 0 ? `${p.avgDailyDemand} ${p.unit}/day` : '0 / day'}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {p.hasSufficientData ? (
                          <span className="font-semibold text-slate-900">
                            {p.forecast7Day} / {p.forecast30Day} {p.unit}
                          </span>
                        ) : (
                          <span className="text-slate-400">Unreliable</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        {p.currentStock === 0 ? (
                          <Badge variant="danger">Depleted</Badge>
                        ) : p.estimatedDaysUntilStockout !== null ? (
                          <div>
                            <span className="font-semibold tabular-nums text-slate-900">
                              ~{p.estimatedDaysUntilStockout} days
                            </span>
                            <div className="text-[11px] text-slate-400">
                              {formatDate(p.estimatedDepletionDate)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">No outbound flow</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <TrendBadge trend={p.trend} />
                      </TableCell>
                      <TableCell className="max-w-[260px]">
                        <Badge
                          variant={
                            p.confidence === 'High'
                              ? 'success'
                              : p.confidence === 'Medium'
                              ? 'info'
                              : 'warning'
                          }
                        >
                          {p.confidence}
                        </Badge>
                        <p className="mt-1 text-[11px] text-slate-500">{p.reliabilityNote}</p>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: SMART REORDER RECOMMENDATIONS */}
        <TabsContent value="reorders" className="space-y-4">
          {reorderList.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-xs text-slate-500">
                All active products have healthy stock buffers. No reorders recommended right now.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {reorderList.map((item) => (
                <Card key={item.productId} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-slate-900">{item.name}</h3>
                          <PriorityBadge priority={item.priority} />
                        </div>
                        <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                          {item.sku} · {item.supplier}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-semibold text-indigo-600 tabular-nums">
                          +{item.suggestedReorderQty} {item.unit}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          Est. {formatCurrency(item.estimatedReorderCost, sym)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-center">
                      <div>
                        <div className="text-[10px] text-slate-400">Current</div>
                        <div className="text-xs font-semibold tabular-nums text-slate-900">
                          {item.currentStock}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Daily Demand</div>
                        <div className="text-xs font-semibold tabular-nums text-slate-900">
                          {item.avgDailyDemand}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Stockout In</div>
                        <div className="text-xs font-semibold tabular-nums text-rose-600">
                          {item.estimatedDaysUntilStockout !== null
                            ? `${item.estimatedDaysUntilStockout}d`
                            : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Safety Stock</div>
                        <div className="text-xs font-semibold tabular-nums text-slate-900">
                          {item.safetyStock}
                        </div>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600">
                      {item.aiExplanation || item.deterministicReason}
                    </p>

                    <div className="flex items-center justify-between pt-1">
                      {item.openOrder ? (
                        <Badge variant="info">
                          Open PO: {item.openOrder.poNumber} ({item.openOrder.status})
                        </Badge>
                      ) : (
                        <span className="text-[11px] text-slate-400">No open PO</span>
                      )}
                      <Button size="sm" variant="outline" onClick={() => navigate('/reorders')}>
                        Create Purchase Order <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 4: INVENTORY HEALTH ANALYSIS */}
        <TabsContent value="health" className="space-y-4">
          {loading || !healthData ? (
            <Skeleton className="h-72 w-full" />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Score & Executive Summary */}
                <Card className="lg:col-span-7">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle>Overall Inventory Health Assessment</CardTitle>
                      <Badge
                        variant={
                          healthScore >= 80 ? 'success' : healthScore >= 55 ? 'warning' : 'danger'
                        }
                      >
                        {healthScore}/100 · {healthStatus}
                      </Badge>
                    </div>
                    <CardDescription>{healthData.formulaExplanation}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          healthScore >= 80
                            ? 'bg-emerald-500'
                            : healthScore >= 55
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                        style={{ width: `${healthScore}%` }}
                      />
                    </div>

                    <div className="rounded-xl border border-violet-200/70 bg-violet-50/40 p-4 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-800">
                        <Sparkles className="h-3.5 w-3.5" />
                        AI Executive Summary
                      </div>
                      <p className="text-xs leading-relaxed text-slate-700">
                        {healthData.executiveSummary}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {/* Deterministic Score Deductions */}
                <Card className="lg:col-span-5">
                  <CardHeader>
                    <CardTitle>How Your Score Was Calculated</CardTitle>
                    <CardDescription>Transparent penalty breakdown from 100 baseline</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {(healthData.deductions || []).length === 0 ? (
                      <p className="text-xs text-emerald-700">
                        No risk deductions — inventory is operating cleanly across all thresholds.
                      </p>
                    ) : (
                      healthData.deductions.map((d) => (
                        <div
                          key={d.factor}
                          className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-medium text-slate-900">{d.factor}</div>
                            <div className="text-[11px] text-slate-500">{d.detail}</div>
                          </div>
                          <span className="font-semibold tabular-nums text-rose-600 shrink-0">
                            −{d.penalty}
                          </span>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Risk Breakdown Grid */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    title: 'Critical Stock Shortages',
                    items: healthData.riskBreakdown?.criticalShortages || [],
                    empty: 'Zero out-of-stock SKUs.',
                    badge: 'danger',
                    meta: (p) => `0 ${p.unit} left`,
                  },
                  {
                    title: 'Slow-Moving / Dead Stock (30d)',
                    items: healthData.riskBreakdown?.slowMovingItems || [],
                    empty: 'No stagnant stock in 30 days.',
                    badge: 'warning',
                    meta: (p) => `${formatCurrency(p.stockValue, sym)} idle`,
                  },
                  {
                    title: 'Overstocked Items',
                    items: healthData.riskBreakdown?.overstockedItems || [],
                    empty: 'No overstocked SKUs detected.',
                    badge: 'info',
                    meta: (p) => `${p.currentStock} / ${p.maxTarget} target`,
                  },
                  {
                    title: 'Irregular Stock Movements',
                    items: healthData.riskBreakdown?.irregularMovements || [],
                    empty: 'No erratic spikes or frequent write-offs.',
                    badge: 'warning',
                    meta: (p) => `${p.outEventCount30} events (30d)`,
                  },
                  {
                    title: 'High-Value Inventory Risks',
                    items: healthData.riskBreakdown?.highValueRisks || [],
                    empty: 'High-value SKUs are well-balanced.',
                    badge: 'danger',
                    meta: (p) => `${formatCurrency(p.stockValue, sym)} (${p.stockStatus})`,
                  },
                ].map((box) => (
                  <Card key={box.title}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle>{box.title}</CardTitle>
                        <Badge variant={box.items.length > 0 ? box.badge : 'success'}>
                          {box.items.length}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {box.items.length === 0 ? (
                        <p className="text-xs text-slate-500 py-3">{box.empty}</p>
                      ) : (
                        <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                          {box.items.slice(0, 6).map((p) => (
                            <div key={p.productId} className="flex items-center justify-between py-2 text-xs">
                              <div className="min-w-0 pr-2">
                                <div className="truncate font-medium text-slate-900">{p.name}</div>
                                <div className="font-mono text-[10px] text-slate-400">{p.sku}</div>
                              </div>
                              <span className="shrink-0 font-medium tabular-nums text-slate-700">
                                {box.meta(p)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}

                {/* Capital Lockup Summary Card */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle>Potential Waste &amp; Capital Lockup</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="text-2xl font-semibold tabular-nums text-amber-600">
                      {formatCurrency(healthData.riskBreakdown?.potentialWasteValue || 0, sym)}
                    </div>
                    <p className="text-xs text-slate-500">
                      Total cost capital tied up in products with zero outbound sales over the last 30 days. Consider clearance bundles or supplier returns.
                    </p>
                    <Button size="sm" variant="outline" onClick={() => navigate('/reports')}>
                      View Valuation Report <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
