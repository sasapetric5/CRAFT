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

type PostType = "Single Tweet" | "Thread Starter";
type Audience = "General" | "Industry Peers" | "Tech Community" | "Customers";
type Goal = "Engagement" | "Visibility" | "Clicks" | "Lead Generation";

interface TweetVariation {
    title: string;
    content: string;
    characterCount: number;
}

interface ParsedOutput {
    tweetVariations: TweetVariation[];
    performanceMetrics: {
        hookStrength: number;
        valueDensity: number;
        ctaClarity: number;
        characterOptimization: number;
    };
    hashtagStrategy: {
        hashtags: { tag: string; tier: string }[];
        analysis: string;
    };
}

const TWITTER_STYLER_PROMPT = `
You are an expert Twitter content strategist and copywriter, specializing in creating character-optimized posts that drive engagement.

**CONSTRAINTS:**
- Max 280 characters. The sweet spot is 240-260 characters.
- Your response MUST be a valid JSON object conforming to the provided schema.

**INPUT:**
- User's Core Message: {USER_MESSAGE}
- Post Type: {POST_TYPE}
- Desired Tone: {TONE}
- Primary Goal: {GOAL}
- Target Audience: {AUDIENCE}

**TASK:**
Based on the user's input, generate a complete report in JSON format.

**JSON Fields Instructions:**

1.  **tweetVariations**: Create three distinct tweet versions based on the input.
    *   Use different strategic templates (e.g., Hot Take, Quick Tip, Question, Framework).
    *   Optimize characters using smart shortening techniques (e.g., "&" for "and", emojis for words).
    *   Ensure each tweet has a strong hook, provides value, includes a clear CTA, and has 1-3 strategic hashtags.
    *   Calculate the final character count for each.

2.  **performanceMetrics**: Score each aspect of the *best* tweet variation you created on a scale of 0-10.
    *   **hookStrength**: How well the first 3 words grab attention.
    *   **valueDensity**: How much value is packed into the short text.
    *   **ctaClarity**: How clear and compelling the call-to-action is.
    *   **characterOptimization**: How effectively the character budget was used.

3.  **hashtagStrategy**:
    *   **hashtags**: Provide the 1-3 hashtags you used. Classify each using a 4-Tier Strategy: Broad, Niche, Targeted, Branded.
    *   **analysis**: Briefly explain your hashtag choices and the overall strategy.
`;

const responseSchema = {
    type: Type.OBJECT,
    properties: {
        tweetVariations: {
            type: Type.ARRAY,
            description: "Three distinct tweet variations, each with a title, content, and character count.",
            items: {
                type: Type.OBJECT,
                properties: {
                    title: { type: Type.STRING, description: "The strategic angle of the tweet (e.g., 'Hot Take Version')." },
                    content: { type: Type.STRING, description: "The full tweet content, including emojis, hashtags, and line breaks." },
                    characterCount: { type: Type.NUMBER, description: "The total character count of the tweet." }
                },
                required: ['title', 'content', 'characterCount']
            }
        },
        performanceMetrics: {
            type: Type.OBJECT,
            properties: {
                hookStrength: { type: Type.NUMBER, description: "Score from 0-10 for the hook's effectiveness." },
                valueDensity: { type: Type.NUMBER, description: "Score from 0-10 for how much value is packed in." },
                ctaClarity: { type: Type.NUMBER, description: "Score from 0-10 for the clarity of the call-to-action." },
                characterOptimization: { type: Type.NUMBER, description: "Score from 0-10 for how well the character count is optimized." }
            },
            required: ['hookStrength', 'valueDensity', 'ctaClarity', 'characterOptimization']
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
                            tier: { type: Type.STRING, description: "Broad, Niche, Targeted, or Branded." }
                        },
                        required: ['tag', 'tier']
                    }
                },
                analysis: { type: Type.STRING, description: "An explanation of the hashtag strategy." }
            },
            required: ['hashtags', 'analysis']
        }
    },
    required: ['tweetVariations', 'performanceMetrics', 'hashtagStrategy']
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
      <div className="bg-brand-primary h-2 rounded-full transition-all duration-500" style={{ width: `${score * 10}%` }}></div>
    </div>
  </div>
);

const TwitterStylerView: React.FC<ModuleViewProps> = ({ module, userId, usesLeft, decrementUse }) => {
    const [input, setInput] = useState('');
    const [postType, setPostType] = useState<PostType>('Single Tweet');
    const [audience, setAudience] = useState<Audience>('Industry Peers');
    const [goal, setGoal] = useState<Goal>('Engagement');
    const [tones, setTones] = useState<string[]>([]);
    
    const [parsedOutput, setParsedOutput] = useState<ParsedOutput | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isQueued, setIsQueued] = useState(false);
    const [isToneSelectorOpen, setIsToneSelectorOpen] = useState(false);
    
    const canGenerate = (usesLeft === 'Unlimited' || usesLeft > 0) && input.trim();
    
    const getPrompt = useCallback(() => {
        return TWITTER_STYLER_PROMPT
            .replace('{USER_MESSAGE}', input)
            .replace('{POST_TYPE}', postType)
            .replace('{AUDIENCE}', audience)
            .replace('{GOAL}', goal)
            .replace('{TONE}', tones.length > 0 ? tones.join(', ') : 'Professional');
    }, [input, postType, audience, goal, tones]);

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
            
            if(userId && parsed.tweetVariations?.[0]?.content) {
                saveGeneration(userId, {
                    moduleId: module.id,
                    moduleName: module.name,
                    inputs: prompt,
                    output: parsed.tweetVariations[0].content,
                });
            }
            if (usesLeft !== 'Unlimited') decrementUse();
        } catch (err) {
            setError(err instanceof Error ? `Failed to generate or parse content: ${err.message}` : 'An unknown error occurred');
        } finally {
            setIsLoading(false);
        }
    }, [canGenerate, getPrompt, decrementUse, usesLeft, module.name, userId]);
    
    const TweetCard: React.FC<{variation: TweetVariation}> = ({ variation }) => {
        const [copySuccess, setCopySuccess] = useState(false);
        const handleCopy = () => {
            navigator.clipboard.writeText(variation.content).then(() => {
                setCopySuccess(true);
                setTimeout(() => setCopySuccess(false), 2000);
            });
        };
        const charColor = variation.characterCount > 280 ? 'text-error' : 'text-text-secondary dark:text-d-text-secondary';

        return (
            <div className="bg-base-100 dark:bg-d-base-100 p-4 rounded-lg shadow-sm relative">
                <h4 className="font-bold text-lg text-text-primary dark:text-d-text-primary">{variation.title}</h4>
                <pre className="text-text-primary dark:text-d-text-primary whitespace-pre-wrap font-sans text-sm leading-relaxed my-3">{variation.content}</pre>
                <div className={`text-xs font-medium ${charColor}`}>{variation.characterCount} / 280 characters</div>
                <button onClick={handleCopy} className="absolute top-3 right-3 p-2 rounded-lg bg-base-200 dark:bg-d-base-200 hover:bg-brand-primary text-text-secondary dark:text-d-text-secondary hover:text-white transition-colors" aria-label="Copy tweet content">
                    <CopyIcon className="h-5 w-5" />
                </button>
                {copySuccess && <div className="absolute bottom-2 right-2 bg-success text-white text-xs px-2 py-0.5 rounded-full animate-fade-in">Copied!</div>}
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
                    <textarea value={input} onChange={e => setInput(e.target.value)} placeholder="Enter your core message or idea..." className={commonTextareaClasses} />
                    
                    <div className="bg-base-200/50 dark:bg-d-base-200/50 p-4 rounded-lg space-y-4 border border-base-300 dark:border-d-base-300">
                        <h3 className="font-semibold text-text-primary dark:text-d-text-primary">Post Parameters</h3>
                       <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className={commonLabelClasses}>Post Type</label>
                                <select value={postType} onChange={e => setPostType(e.target.value as PostType)} className={commonInputClasses}>
                                    <option>Single Tweet</option><option>Thread Starter</option>
                                </select>
                            </div>
                            <div>
                                <label className={commonLabelClasses}>Audience</label>
                                <select value={audience} onChange={e => setAudience(e.target.value as Audience)} className={commonInputClasses}>
                                    <option>Industry Peers</option><option>General</option><option>Tech Community</option><option>Customers</option>
                                </select>
                            </div>
                             <div>
                                <label className={commonLabelClasses}>Goal</label>
                                <select value={goal} onChange={e => setGoal(e.target.value as Goal)} className={commonInputClasses}>
                                    <option>Engagement</option><option>Visibility</option><option>Clicks</option><option>Lead Generation</option>
                                </select>
                            </div>
                       </div>
                    </div>

                    <button onClick={() => setIsToneSelectorOpen(true)} className="bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg p-4 w-full text-left hover:border-brand-primary/50 transition-colors">
                        <div className="flex justify-between items-center"><div className="flex items-center gap-2"><span role="img" aria-label="palette emoji" className="text-xl">🎨</span><h3 className="font-semibold text-text-primary dark:text-d-text-primary">Tone Control</h3></div><div className="text-sm font-medium bg-base-300 dark:bg-d-base-300 px-3 py-1.5 rounded-full text-text-secondary dark:text-d-text-secondary"><span className="font-bold text-text-primary dark:text-d-text-primary">{tones.length}</span> / 3</div></div>
                    </button>
                    
                    <button onClick={handleGenerate} disabled={isLoading || !canGenerate} className="w-full flex justify-center items-center px-6 py-3 border border-transparent text-base font-medium rounded-xl shadow-sm text-white bg-brand-primary hover:bg-gradient-to-r hover:from-brand-primary hover:to-accent disabled:bg-base-300 dark:disabled:bg-d-base-300 disabled:cursor-not-allowed disabled:text-text-secondary dark:disabled:text-d-text-secondary transition-all duration-300">
                        {isLoading && <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>}
                        {isLoading ? 'Crafting Tweet...' : (isQueued ? 'Request Queued' : 'Generate Tweet')}
                    </button>
                    {isQueued && <p className="text-center text-accent text-sm mt-2">You're offline. Request will be processed when you reconnect.</p>}
                    {!canGenerate && !isQueued && <p className="text-center text-yellow-500 text-sm mt-2">Please enter a message to generate a tweet.</p>}
                </div>

                <div className="bg-base-200/50 dark:bg-d-base-200/50 rounded-lg p-4 min-h-[500px] overflow-y-auto">
                    {isLoading && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Crafting your punchy tweet...</p>}
                    {!isLoading && !parsedOutput && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Your expert-crafted Twitter post and analysis will appear here.</p>}
                    {parsedOutput && (
                        <div className="space-y-6">
                             <div className="space-y-4">
                                <h3 className="text-xl font-bold text-text-primary dark:text-d-text-primary font-heading">Tweet Variations</h3>
                                {parsedOutput.tweetVariations.map((v, i) => <TweetCard key={i} variation={v} />)}
                            </div>
                            
                            <div className="space-y-2">
                                 <Accordion title="📊 Performance Metrics" defaultOpen={true}>
                                    <div className="space-y-4 p-2">
                                        <ScoreBar score={parsedOutput.performanceMetrics.hookStrength} label="Hook Strength" />
                                        <ScoreBar score={parsedOutput.performanceMetrics.valueDensity} label="Value Density" />
                                        <ScoreBar score={parsedOutput.performanceMetrics.ctaClarity} label="CTA Clarity" />
                                        <ScoreBar score={parsedOutput.performanceMetrics.characterOptimization} label="Character Optimization" />
                                    </div>
                                </Accordion>
                                <Accordion title="🚀 Hashtag Strategy" defaultOpen={true}>
                                    <div className="space-y-4 p-2">
                                         <p className="text-xs text-text-secondary dark:text-d-text-secondary">{parsedOutput.hashtagStrategy.analysis}</p>
                                         <div className="pt-2">
                                            <h4 className="text-sm font-semibold text-text-primary dark:text-d-text-primary mb-2">Recommended Hashtags:</h4>
                                            <div className="flex flex-wrap gap-2">
                                                {parsedOutput.hashtagStrategy.hashtags.map((h, i) => (
                                                    <div key={i} className="bg-base-300 dark:bg-d-base-300 px-2 py-1 rounded-md text-xs">
                                                        <span className="font-semibold text-text-primary dark:text-d-text-primary">{h.tag}</span>
                                                        <span className="text-text-secondary dark:text-d-text-secondary ml-1.5">({h.tier})</span>
                                                    </div>
                                                ))}
                                            </div>
                                         </div>
                                    </div>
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

export default TwitterStylerView;
