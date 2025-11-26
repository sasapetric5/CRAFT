import React, { useState, useCallback } from 'react';
import type { Module } from '../types';
import { generateContent } from '../services/geminiService';
import { addToQueue } from '../services/offlineService';
import CopyIcon from './icons/CopyIcon';
import ChevronDownIcon from './icons/ChevronDownIcon';
import ToneSelector from './ToneSelector';

interface ModuleViewProps {
  module: Module;
  usesLeft: number | 'Unlimited';
  decrementUse: () => void;
  isPremium: boolean;
}

type ConversionGoal = 'Leads' | 'Sales' | 'Sign-ups' | 'Downloads';

const LANDING_PAGE_COPY_PROMPT = `
You are a conversion rate optimization expert and landing page specialist. Create high-converting, persuasive landing page copy that drives action, builds trust, and maximizes conversions.

**INPUT:**
- Product/Service: {PRODUCT_SERVICE}
- Target Audience: {TARGET_AUDIENCE} (Demographics, pain points, goals)
- Primary Offer: {PRIMARY_OFFER} (What you're selling/promoting)
- Unique Value Proposition: {UVP} (What makes you different)
- Desired Action: {DESIRED_ACTION} (Sign up/Buy now/Download/Contact/Register)
- Conversion Goal: {CONVERSION_GOAL} (Leads/Sales/Sign-ups/Downloads)
- Tone: {SELECTED_TONES}

**TASK:**
First, provide the full landing page copy organized by sections (Hero, Problem/Solution, etc.).
Second, provide the comprehensive analysis sections (Strategy Framework, Copywriting Techniques, etc.) as a detailed breakdown of your work.

**COMPREHENSIVE LANDING PAGE CREATION:**

## 1. FULL LANDING PAGE COPY
[Generate the full landing page copy here, section by section]

## 2. LANDING PAGE STRATEGY FRAMEWORK
[Provide the strategy framework analysis here]

## 3. COPYWRITING TECHNIQUES
[Provide the copywriting techniques analysis here]

## 4. CONVERSION OPTIMIZATION ELEMENTS
[Provide the conversion optimization analysis here]
`;

interface ParsedOutput {
    copy: string;
    strategy: string;
    techniques: string;
    optimization: string;
}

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


const LandingPageCopyView: React.FC<ModuleViewProps> = ({ module, usesLeft, decrementUse }) => {
    const [productService, setProductService] = useState('');
    const [targetAudience, setTargetAudience] = useState('');
    const [primaryOffer, setPrimaryOffer] = useState('');
    const [uvp, setUvp] = useState('');
    const [desiredAction, setDesiredAction] = useState('');
    const [conversionGoal, setConversionGoal] = useState<ConversionGoal>('Leads');
    const [tones, setTones] = useState<string[]>([]);
    
    const [output, setOutput] = useState('');
    const [parsedOutput, setParsedOutput] = useState<ParsedOutput | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isQueued, setIsQueued] = useState(false);
    const [isToneSelectorOpen, setIsToneSelectorOpen] = useState(false);
    
    const canGenerate = (usesLeft === 'Unlimited' || usesLeft > 0) && productService.trim();
    
    const parseOutput = useCallback((text: string): ParsedOutput | null => {
        try {
            const getSection = (start: string, end: string) => {
                const regex = new RegExp(`${start}([\\s\\S]*?)(?=${end}|$)`, 'im');
                const match = text.match(regex);
                return match ? match[1].trim() : 'Could not parse this section.';
            };

            return {
                copy: getSection('## 1. FULL LANDING PAGE COPY', '## 2. LANDING PAGE STRATEGY FRAMEWORK'),
                strategy: getSection('## 2. LANDING PAGE STRATEGY FRAMEWORK', '## 3. COPYWRITING TECHNIQUES'),
                techniques: getSection('## 3. COPYWRITING TECHNIQUES', '## 4. CONVERSION OPTIMIZATION ELEMENTS'),
                optimization: getSection('## 4. CONVERSION OPTIMIZATION ELEMENTS', '$'),
            };
        } catch (e) {
            console.error("Failed to parse Landing Page output:", e);
            return null;
        }
    }, []);

    const getPrompt = useCallback(() => {
        return LANDING_PAGE_COPY_PROMPT
            .replace('{PRODUCT_SERVICE}', productService)
            .replace('{TARGET_AUDIENCE}', targetAudience)
            .replace('{PRIMARY_OFFER}', primaryOffer)
            .replace('{UVP}', uvp)
            .replace('{DESIRED_ACTION}', desiredAction)
            .replace('{CONVERSION_GOAL}', conversionGoal)
            .replace('{SELECTED_TONES}', tones.length > 0 ? tones.join(', ') : 'Not specified');
    }, [productService, targetAudience, primaryOffer, uvp, desiredAction, conversionGoal, tones]);

    const handleGenerate = useCallback(async () => {
        if (!canGenerate) return;
        setIsLoading(true);
        setError(null);
        setOutput('');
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
            const result = await generateContent(prompt);
            setOutput(result);
            setParsedOutput(parseOutput(result));
            if (usesLeft !== 'Unlimited') decrementUse();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred');
        } finally {
            setIsLoading(false);
        }
    }, [canGenerate, getPrompt, decrementUse, usesLeft, module.name, parseOutput]);

    const formatContent = (text: string): { __html: string } => {
        if (!text) return { __html: '' };
        return { __html: text
            .replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-text-primary dark:text-d-text-primary">$1</strong>')
            .replace(/^###\s*(.*)/gm, '<h4 class="text-md font-semibold text-text-primary dark:text-d-text-primary mt-4 mb-2">$1</h4>')
            .replace(/^- (.*$)/gm, '<li class="ml-4 list-disc">$1</li>')
            .replace(/\n/g, '<br />')
            .replace(/<br \/>\s*<li/g, '<li')
        };
    };

    const CopyButton: React.FC<{ text: string }> = ({ text }) => {
        const [copySuccess, setCopySuccess] = useState(false);
        const handleCopy = () => {
            if (!text) return;
            navigator.clipboard.writeText(text).then(() => {
                setCopySuccess(true);
                setTimeout(() => setCopySuccess(false), 2000);
            });
        };
        return (
            <button onClick={handleCopy} className="absolute top-3 right-3 p-2 rounded-lg bg-base-300 dark:bg-d-base-300 hover:bg-brand-primary text-text-secondary dark:text-d-text-secondary hover:text-white transition-colors" aria-label="Copy to clipboard">
                {copySuccess ? 'Copied!' : <CopyIcon className="h-5 w-5" />}
            </button>
        );
    };

    const commonTextareaClasses = "w-full min-h-[120px] p-4 bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-primary text-text-primary dark:text-d-text-primary transition-colors";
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
                    <textarea value={productService} onChange={e => setProductService(e.target.value)} placeholder="Product/Service Description..." className={commonTextareaClasses} />
                    
                    <div className="bg-base-200/50 dark:bg-d-base-200/50 p-4 rounded-lg space-y-4 border border-base-300 dark:border-d-base-300">
                        <h3 className="font-semibold text-text-primary dark:text-d-text-primary">Landing Page Details</h3>
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className={commonLabelClasses}>Target Audience</label>
                                <input value={targetAudience} onChange={e => setTargetAudience(e.target.value)} placeholder="e.g., small business owners" className={commonInputClasses} />
                            </div>
                            <div>
                                <label className={commonLabelClasses}>Primary Offer</label>
                                <input value={primaryOffer} onChange={e => setPrimaryOffer(e.target.value)} placeholder="e.g., 14-day free trial" className={commonInputClasses} />
                            </div>
                            <div className="md:col-span-2">
                                <label className={commonLabelClasses}>Unique Value Proposition</label>
                                <input value={uvp} onChange={e => setUvp(e.target.value)} placeholder="e.g., The only AI that..." className={commonInputClasses} />
                            </div>
                            <div>
                                <label className={commonLabelClasses}>Desired Action</label>
                                <input value={desiredAction} onChange={e => setDesiredAction(e.target.value)} placeholder="e.g., Sign up for free trial" className={commonInputClasses} />
                            </div>
                            <div>
                                <label className={commonLabelClasses}>Conversion Goal</label>
                                <select value={conversionGoal} onChange={e => setConversionGoal(e.target.value as ConversionGoal)} className={commonInputClasses}>
                                    <option>Leads</option><option>Sales</option><option>Sign-ups</option><option>Downloads</option>
                                </select>
                            </div>
                       </div>
                    </div>

                    <button onClick={() => setIsToneSelectorOpen(true)} className="bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg p-4 w-full text-left hover:border-brand-primary/50 transition-colors">
                        <div className="flex justify-between items-center"><div className="flex items-center gap-2"><span role="img" aria-label="palette emoji" className="text-xl">🎨</span><h3 className="font-semibold text-text-primary dark:text-d-text-primary">Tone Control</h3></div><div className="text-sm font-medium bg-base-300 dark:bg-d-base-300 px-3 py-1.5 rounded-full text-text-secondary dark:text-d-text-secondary"><span className="font-bold text-text-primary dark:text-d-text-primary">{tones.length}</span> / 3</div></div>
                    </button>
                    
                    <button onClick={handleGenerate} disabled={isLoading || !canGenerate} className="w-full flex justify-center items-center px-6 py-3 border border-transparent text-base font-medium rounded-xl shadow-sm text-white bg-brand-primary hover:bg-gradient-to-r hover:from-brand-primary hover:to-accent disabled:bg-base-300 dark:disabled:bg-d-base-300 disabled:cursor-not-allowed disabled:text-text-secondary dark:disabled:text-d-text-secondary transition-all duration-300">
                        {isLoading ? <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> : null}
                        {isLoading ? 'Crafting Copy...' : (isQueued ? 'Request Queued' : 'Generate Landing Page')}
                    </button>
                    {isQueued && <p className="text-center text-accent text-sm mt-2">You're offline. Request will be processed when you reconnect.</p>}
                    {!canGenerate && !isQueued && productService.trim() && <p className="text-center text-yellow-500 text-sm mt-2">You have no uses left for today.</p>}
                </div>
                <div className="bg-base-200/50 dark:bg-d-base-200/50 rounded-lg p-4 min-h-[500px] overflow-y-auto">
                    {isLoading && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Crafting your high-conversion landing page...</p>}
                    {!isLoading && !output && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Your comprehensive landing page will appear here.</p>}
                    {parsedOutput ? (
                        <div className="space-y-6">
                            <div className="relative bg-base-200 dark:bg-d-base-200 p-4 rounded-lg border border-base-300 dark:border-d-base-300">
                                <h3 className="font-bold text-lg text-text-primary dark:text-d-text-primary mb-2">Full Landing Page Copy</h3>
                                <CopyButton text={parsedOutput.copy} />
                                <div className="prose prose-sm dark:prose-invert max-w-none text-text-primary dark:text-d-text-primary" dangerouslySetInnerHTML={formatContent(parsedOutput.copy)} />
                            </div>
                            
                            <div className="space-y-2 pt-4">
                                <h3 className="text-xl font-bold text-text-primary dark:text-d-text-primary font-heading mb-2">Strategy & Analysis</h3>
                                <Accordion title={<>📊 <span className="ml-2">Strategy Framework</span></>} defaultOpen={true}><div dangerouslySetInnerHTML={formatContent(parsedOutput.strategy)}/></Accordion>
                                <Accordion title={<>✍️ <span className="ml-2">Copywriting Techniques</span></>}><div dangerouslySetInnerHTML={formatContent(parsedOutput.techniques)}/></Accordion>
                                <Accordion title={<>🚀 <span className="ml-2">Conversion Optimization</span></>}><div dangerouslySetInnerHTML={formatContent(parsedOutput.optimization)}/></Accordion>
                            </div>
                        </div>
                    ) : ( !isLoading && output && <div className="p-2"><h3 className="text-lg font-semibold text-error mb-2">Could not parse AI response.</h3><p className="text-sm text-text-secondary dark:text-d-text-secondary mb-4">Displaying raw output:</p><pre className="whitespace-pre-wrap text-xs">{output}</pre></div> )}
                </div>
            </div>
            {error && <div className="max-w-7xl mx-auto mt-6 text-center bg-error/20 text-error p-4 rounded-lg">{error}</div>}
        </div>
        <ToneSelector isOpen={isToneSelectorOpen} onClose={() => setIsToneSelectorOpen(false)} selectedTones={tones} onTonesChange={setTones} />
        </>
    );
};

export default LandingPageCopyView;