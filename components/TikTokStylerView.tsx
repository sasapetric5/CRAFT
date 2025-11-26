import React, { useState, useCallback } from 'react';
import type { Module } from '../types';
import { generateContent } from '../services/geminiService';
import { addToQueue } from '../services/offlineService';
import { saveGeneration } from '../services/historyService';
import ToneSelector from './ToneSelector';
import CopyIcon from './icons/CopyIcon';
import ChevronDownIcon from './icons/ChevronDownIcon';
import { Type } from '@google/genai';

interface ModuleViewProps {
  module: Module;
  userId: string | null;
  usesLeft: number | 'Unlimited';
  decrementUse: () => void;
  isPremium: boolean;
}

type Niche = "Beauty/Cosmetics" | "Education/Tutorial" | "Comedy/Entertainment" | "Business/Finance";
type Goal = "Virality" | "Engagement" | "Sales" | "Brand Awareness";

interface VideoIdea {
    hook: string;
    contentIdea: string;
    suggestedAudio: string;
}

interface ParsedOutput {
    videoIdeas: VideoIdea[];
    optimizedCaption: {
        content: string;
        cta: string;
    };
    hashtagStrategy: {
        hashtags: { tag: string; tier: string }[];
        analysis: string;
    };
    performanceAnalysis: {
        viralityScore: number;
        engagementPotential: number;
        hookStrength: number;
    };
}

const TIKTOK_STYLER_PROMPT = `
You are an expert TikTok content strategist and viral marketer. Your task is to transform a user's idea into a complete, optimized package of viral video ideas, captions, and strategy.

**CONSTRAINTS:**
- Captions should be 100-150 characters.
- Hashtag sets should have 3-5 strategic tags.
- Your response MUST be a valid JSON object conforming to the provided schema.

**INPUT:**
- User's Core Idea: {USER_IDEA}
- Content Niche: {NICHE}
- Primary Goal: {GOAL}
- Desired Tone: {TONE}

**JSON Fields Instructions:**

1.  **videoIdeas**: Generate three distinct, viral-ready video ideas based on the user's input. For each idea:
    *   Create a powerful 3-second hook.
    *   Describe the core content of the video (15-60 seconds).
    *   Suggest a type of trending audio that would fit.

2.  **optimizedCaption**: Craft a single, powerful caption to be used with one of the video ideas.
    *   The \`content\` should be short, punchy, and use emojis.
    *   The \`cta\` should be a clear, engagement-driving question or command.

3.  **hashtagStrategy**:
    *   **hashtags**: Provide 3-5 strategic hashtags based on the 4-Tier Strategy (Broad, Niche, Targeted, Branded).
    *   **analysis**: Briefly explain your hashtag choices.

4.  **performanceAnalysis**: Score the potential of the generated content on a scale of 1-10.
    *   **viralityScore**: Overall potential to go viral.
    *   **engagementPotential**: Potential for comments, likes, and shares.
    *   **hookStrength**: The power of the generated hooks to stop scrolling.
`;

const responseSchema = {
    type: Type.OBJECT,
    properties: {
        videoIdeas: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    hook: { type: Type.STRING, description: "A 3-second hook for the video." },
                    contentIdea: { type: Type.STRING, description: "A brief description of the video content." },
                    suggestedAudio: { type: Type.STRING, description: "A suggestion for a trending audio type or specific sound." }
                },
                required: ['hook', 'contentIdea', 'suggestedAudio']
            }
        },
        optimizedCaption: {
            type: Type.OBJECT,
            properties: {
                content: { type: Type.STRING, description: "The main caption, 100-150 characters, with emojis and line breaks." },
                cta: { type: Type.STRING, description: "A clear call-to-action for the end of the caption." }
            },
            required: ['content', 'cta']
        },
        hashtagStrategy: {
            type: Type.OBJECT,
            properties: {
                hashtags: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            tag: { type: Type.STRING },
                            tier: { type: Type.STRING, description: "Broad, Niche, Targeted, or Branded" }
                        },
                        required: ['tag', 'tier']
                    }
                },
                analysis: { type: Type.STRING, description: "Explanation of the hashtag strategy." }
            },
            required: ['hashtags', 'analysis']
        },
        performanceAnalysis: {
            type: Type.OBJECT,
            properties: {
                viralityScore: { type: Type.NUMBER, description: "Predicted virality score (1-10)." },
                engagementPotential: { type: Type.NUMBER, description: "Predicted engagement potential (1-10)." },
                hookStrength: { type: Type.NUMBER, description: "Strength of the hooks (1-10)." }
            },
            required: ['viralityScore', 'engagementPotential', 'hookStrength']
        }
    },
    required: ['videoIdeas', 'optimizedCaption', 'hashtagStrategy', 'performanceAnalysis']
};


const Accordion: React.FC<{ title: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }> = ({ title, children, defaultOpen = false }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="bg-base-200 dark:bg-d-base-200 rounded-lg border border-base-300 dark:border-d-base-300 overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex justify-between items-center p-4 text-left hover:bg-base-300/50 dark:hover:bg-d-base-300/50 transition-colors"
        aria-expanded={isOpen}
      >
        <h3 className="font-semibold text-text-primary dark:text-d-text-primary flex items-center gap-3">{title}</h3>
        <ChevronDownIcon className={`h-5 w-5 text-text-secondary dark:text-d-text-secondary transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      {isOpen && (
        <div className="p-4 border-t border-base-300 dark:border-d-base-300 text-text-secondary dark:text-d-text-secondary leading-relaxed animate-fade-in text-sm">
          {children}
        </div>
      )}
    </div>
  );
};

const ScoreBar: React.FC<{ score: number; label: string }> = ({ score, label }) => (
  <div>
    <div className="flex justify-between items-center mb-1">
      <span className="text-sm font-medium text-text-secondary dark:text-d-text-secondary">{label}</span>
      <span className="text-sm font-bold text-text-primary dark:text-d-text-primary">{score}/10</span>
    </div>
    <div className="w-full bg-base-300 dark:bg-d-base-300 rounded-full h-2">
      <div className="bg-gradient-to-r from-brand-secondary to-brand-primary h-2 rounded-full transition-all duration-500" style={{ width: `${score * 10}%` }}></div>
    </div>
  </div>
);

const TikTokStylerView: React.FC<ModuleViewProps> = ({ module, userId, usesLeft, decrementUse }) => {
    const [input, setInput] = useState('');
    const [niche, setNiche] = useState<Niche>('Education/Tutorial');
    const [goal, setGoal] = useState<Goal>('Virality');
    const [tones, setTones] = useState<string[]>([]);
    
    const [parsedOutput, setParsedOutput] = useState<ParsedOutput | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isQueued, setIsQueued] = useState(false);
    const [isToneSelectorOpen, setIsToneSelectorOpen] = useState(false);

    const canGenerate = (usesLeft === 'Unlimited' || usesLeft > 0) && input.trim();
    
    const getPrompt = useCallback(() => {
        return TIKTOK_STYLER_PROMPT
            .replace('{USER_IDEA}', input)
            .replace('{NICHE}', niche)
            .replace('{GOAL}', goal)
            .replace('{TONE}', tones.length > 0 ? tones.join(', ') : 'Not specified');
    }, [input, niche, goal, tones]);

    const handleGenerate = useCallback(async () => {
        if (!canGenerate) return;
        setIsLoading(true);
        setError(null);
        setParsedOutput(null);
        setIsQueued(false);

        const prompt = getPrompt();

        if (!navigator.onLine) {
            try {
                if (Notification.permission !== 'granted') await Notification.requestPermission();
                await addToQueue({ prompt, moduleName: module.name });
                setIsQueued(true);
            } catch (queueError) {
                setError("Could not save request for offline processing.");
            } finally {
                setIsLoading(false);
            }
            return;
        }

        try {
            const result = await generateContent(prompt, {
                responseMimeType: "application/json",
                responseSchema: responseSchema,
            });
            const parsed = JSON.parse(result);
            setParsedOutput(parsed);
            
            if(userId && parsed.optimizedCaption?.content) {
                saveGeneration(userId, {
                    moduleId: module.id,
                    moduleName: module.name,
                    inputs: prompt,
                    output: `${parsed.optimizedCaption.content}\n${parsed.optimizedCaption.cta}`,
                });
            }
            if (usesLeft !== 'Unlimited') decrementUse();
        } catch (err) {
            setError(err instanceof Error ? `Failed to generate or parse content: ${err.message}` : 'An unknown error occurred');
        } finally {
            setIsLoading(false);
        }
    }, [canGenerate, getPrompt, decrementUse, usesLeft, module.name, userId]);

    const IdeaCard: React.FC<{idea: VideoIdea, index: number}> = ({ idea, index }) => {
        return (
            <div className="bg-base-100 dark:bg-d-base-100 p-4 rounded-lg shadow-sm">
                <h4 className="font-bold text-lg text-text-primary dark:text-d-text-primary">Idea {index + 1}</h4>
                <div className="mt-2 space-y-2 text-sm">
                    <p><strong className="text-text-secondary dark:text-d-text-secondary">Hook:</strong> {idea.hook}</p>
                    <p><strong className="text-text-secondary dark:text-d-text-secondary">Content:</strong> {idea.contentIdea}</p>
                    <p><strong className="text-text-secondary dark:text-d-text-secondary">Audio:</strong> {idea.suggestedAudio}</p>
                </div>
            </div>
        )
    };

    const commonTextareaClasses = "w-full min-h-[150px] p-4 bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-primary text-text-primary dark:text-d-text-primary transition-colors";
    const commonInputClasses = "w-full p-2 bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-primary text-text-primary dark:text-d-text-primary transition-colors";
    const commonLabelClasses = "block text-sm font-medium text-text-secondary dark:text-d-text-secondary mb-1";
    
    return (
        <>
        <div className="max-w-7xl mx-auto flex flex-col gap-8 animate-fade-in">
            <div className="text-center">
                <h2 className="text-3xl font-bold text-text-primary dark:text-d-text-primary font-heading">{module.name}</h2>
                <p className="text-md text-text-secondary dark:text-d-text-secondary mt-2">{module.description}</p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <div className="space-y-4">
                    <textarea value={input} onChange={e => setInput(e.target.value)} placeholder="Enter your core topic or idea..." className={commonTextareaClasses} />
                    
                    <div className="bg-base-200/50 dark:bg-d-base-200/50 p-4 rounded-lg space-y-4 border border-base-300 dark:border-d-base-300">
                        <h3 className="font-semibold text-text-primary dark:text-d-text-primary">Post Parameters</h3>
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className={commonLabelClasses}>Content Niche</label>
                                <select value={niche} onChange={e => setNiche(e.target.value as Niche)} className={commonInputClasses}>
                                    <option>Beauty/Cosmetics</option>
                                    <option>Education/Tutorial</option>
                                    <option>Comedy/Entertainment</option>
                                    <option>Business/Finance</option>
                                </select>
                            </div>
                            <div>
                                <label className={commonLabelClasses}>Primary Goal</label>
                                <select value={goal} onChange={e => setGoal(e.target.value as Goal)} className={commonInputClasses}>
                                    <option>Virality</option><option>Engagement</option><option>Sales</option><option>Brand Awareness</option>
                                </select>
                            </div>
                       </div>
                    </div>

                    <button onClick={() => setIsToneSelectorOpen(true)} className="bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg p-4 w-full text-left hover:border-brand-primary/50 transition-colors">
                        <div className="flex justify-between items-center"><div className="flex items-center gap-2"><span role="img" aria-label="palette emoji" className="text-xl">🎨</span><h3 className="font-semibold text-text-primary dark:text-d-text-primary">Tone Control</h3></div><div className="text-sm font-medium bg-base-300 dark:bg-d-base-300 px-3 py-1.5 rounded-full text-text-secondary dark:text-d-text-secondary"><span className="font-bold text-text-primary dark:text-d-text-primary">{tones.length}</span> / 3</div></div>
                    </button>
                    
                    <button onClick={handleGenerate} disabled={isLoading || !canGenerate} className="w-full flex justify-center items-center px-6 py-3 border border-transparent text-base font-medium rounded-xl shadow-sm text-white bg-brand-primary hover:bg-gradient-to-r hover:from-brand-primary hover:to-accent disabled:bg-base-300 dark:disabled:bg-d-base-300 disabled:cursor-not-allowed disabled:text-text-secondary dark:disabled:text-d-text-secondary transition-all duration-300">
                        {isLoading && <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>}
                        {isLoading ? 'Generating Ideas...' : (isQueued ? 'Request Queued' : 'Generate TikTok Content')}
                    </button>
                    {isQueued && <p className="text-center text-accent text-sm mt-2">You're offline. Request will be processed when you reconnect.</p>}
                    {!canGenerate && !isQueued && <p className="text-center text-yellow-500 text-sm mt-2">Please enter a topic or idea to get started.</p>}
                </div>

                <div className="bg-base-200/50 dark:bg-d-base-200/50 rounded-lg p-4 min-h-[500px] overflow-y-auto">
                    {isLoading && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Generating viral content...</p>}
                    {!isLoading && !parsedOutput && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Your viral TikTok package will appear here.</p>}
                    {parsedOutput && (
                        <div className="space-y-6">
                            <div className="space-y-4">
                                <h3 className="text-xl font-bold text-text-primary dark:text-d-text-primary font-heading">Viral Video Ideas</h3>
                                {parsedOutput.videoIdeas.map((idea, i) => <IdeaCard key={i} idea={idea} index={i} />)}
                            </div>

                             <Accordion title="✍️ Optimized Caption & Hashtags" defaultOpen={true}>
                                <div className="bg-base-100 dark:bg-d-base-100 p-3 rounded-lg shadow-sm relative group">
                                    <pre className="text-text-primary dark:text-d-text-primary whitespace-pre-wrap font-sans text-sm leading-relaxed">{parsedOutput.optimizedCaption.content}\n\n{parsedOutput.optimizedCaption.cta}</pre>
                                     <div className="flex flex-wrap gap-2 mt-4">
                                        {parsedOutput.hashtagStrategy.hashtags.map((h, i) => (
                                            <div key={i} className="bg-base-200 dark:bg-d-base-200 px-2 py-1 rounded-md text-xs font-semibold text-brand-primary">
                                                {h.tag}
                                            </div>
                                        ))}
                                    </div>
                                    <button onClick={() => navigator.clipboard.writeText(`${parsedOutput.optimizedCaption.content}\n\n${parsedOutput.optimizedCaption.cta}\n\n${parsedOutput.hashtagStrategy.hashtags.map(h=>h.tag).join(' ')}`)} className="absolute top-2 right-2 p-1 rounded-md bg-base-200 dark:bg-d-base-200 opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Copy caption & hashtags">
                                        <CopyIcon className="h-4 w-4" />
                                    </button>
                                </div>
                            </Accordion>
                            
                            <div className="space-y-2">
                                <Accordion title="📊 Performance Analysis" defaultOpen={true}>
                                    <div className="space-y-4 p-2">
                                        <ScoreBar score={parsedOutput.performanceAnalysis.hookStrength} label="Hook Strength" />
                                        <ScoreBar score={parsedOutput.performanceAnalysis.engagementPotential} label="Engagement Potential" />
                                        <ScoreBar score={parsedOutput.performanceAnalysis.viralityScore} label="Virality Score" />
                                    </div>
                                </Accordion>
                                <Accordion title="🚀 Hashtag Strategy">
                                     <p className="text-xs p-2 text-text-secondary dark:text-d-text-secondary">{parsedOutput.hashtagStrategy.analysis}</p>
                                </Accordion>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            {error && <div className="max-w-7xl mx-auto mt-6 text-center bg-error/20 text-error p-4 rounded-lg">{error}</div>}
        </div>
        <ToneSelector isOpen={isToneSelectorOpen} onClose={() => setIsToneSelectorOpen(false)} selectedTones={tones} onTonesChange={setTones} />
        </>
    );
};

export default TikTokStylerView;
