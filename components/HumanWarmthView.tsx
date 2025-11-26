import React, { useState, useCallback } from 'react';
import type { Module } from '../types';
import { generateContent } from '../services/geminiService';
import { addToQueue } from '../services/offlineService';
import CopyIcon from './icons/CopyIcon';
import ChevronDownIcon from './icons/ChevronDownIcon';

interface ModuleViewProps {
  module: Module;
  userId: string | null;
  usesLeft: number | 'Unlimited';
  decrementUse: () => void;
  isPremium: boolean;
}

type TargetAudience = 'General Public' | 'Customers' | 'Colleagues' | 'Friends & Family';
type DesiredTone = 'Friendly & Approachable' | 'Empathetic & Caring' | 'Enthusiastic & Positive' | 'Authentic & Genuine';
type Relationship = 'First Interaction' | 'Ongoing Relationship' | 'Familiar Acquaintances';
type WarmthIntensity = 'Subtle Touch' | 'Moderate Warmth' | 'Very Personable';

const HUMAN_WARMTH_PROMPT = `
You are an expert in communication psychology and human-centered writing. Transform cold, impersonal, or overly formal text into warm, engaging, and genuinely human communication.

**INPUT:**
- Original Text: {ORIGINAL_TEXT}
- Target Audience: {TARGET_AUDIENCE}
- Desired Tone: {DESIRED_TONE}
- Relationship Context: {RELATIONSHIP}
- Warmth Intensity: {WARMTH_INTENSITY}

**TASK:**
Generate a comprehensive human warmth enhancement report. The output MUST follow this structure exactly:

**WARMTH & RELATABILITY ANALYSIS:**
- **Emotional Temperature:** [e.g., Cold (2.1/10)]
- **Relatability Score:** [e.g., Low (3.5/10)]
- **Authenticity Index:** [e.g., Impersonal (1.8/10)]
- **Key Issues:** [e.g., Overly formal, passive voice, lacks personal touch]

❤️ **HUMANIZED VERSIONS:**
---
## 🎯 **FRIENDLY & APPROACHABLE VERSION**
"[Rewritten text]"

**Warmth Analysis:**
- Emotional Temperature: [New Score]/10 → [Change]
- Relatability Score: [New Score]/10 → [Change]
- Authenticity Index: [New Score]/10 → [Change]

**Key Transformations:**
• "[Change 1]" → "[New Phrase]" ([Reason: e.g., Uses conversational language])
• "[Change 2]" → "[New Phrase]" ([Reason: e.g., Adds a personal touch])
---
## 🤗 **EMPATHETIC & CARING VERSION**
"[Rewritten text]"

**Warmth Analysis:**
... (same structure as above)
**Key Transformations:**
... (same structure as above)
---
## ✨ **ENTHUSIASTIC & POSITIVE VERSION**
"[Rewritten text]"

**Warmth Analysis:**
... (same structure as above)
**Key Transformations:**
... (same structure as above)
---

📊 **ENHANCEMENT EFFECTIVENESS METRICS:**
**Overall Success Score: [Score]/10**
- **Warmth Increase**: [Score]/10
- **Relatability Boost**: [Score]/10
- **Authenticity Improvement**: [Score]/10
- **Message Clarity Preservation**: [Score]/10

🧠 **PSYCHOLOGICAL IMPACT ANALYSIS:**
**Original Text:**
- Likely Reader Feeling: [e.g., Distanced, unimportant, confused]
- Action Likelihood: [e.g., Low]
**Humanized Versions:**
- Likely Reader Feeling: [e.g., Valued, understood, engaged]
- Action Likelihood: [e.g., High]

🔧 **HUMANIZATION TECHNIQUES APPLIED:**
• **Use of Contractions:** [e.g., "do not" to "don't" to feel more natural.]
• **Personal Pronouns:** [e.g., "The user" to "you" to create a direct connection.]
• **Active Voice:** [e.g., Switched from passive to active for more energy.]
• **Positive Framing:** [e.g., Rephrased negative statements into positive opportunities.]
• **Conversational Language:** [e.g., Replaced jargon with everyday words.]
`;

interface Version {
    title: string;
    content: string;
    analysis: string;
    transformations: string;
}
interface ParsedOutput {
    warmthAnalysis: string;
    versions: Version[];
    effectivenessMetrics: string;
    psychologicalImpact: string;
    techniques: string;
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


const HumanWarmthView: React.FC<ModuleViewProps> = ({ module, userId, usesLeft, decrementUse }) => {
    const [input, setInput] = useState('');
    const [output, setOutput] = useState('');
    const [parsedOutput, setParsedOutput] = useState<ParsedOutput | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isQueued, setIsQueued] = useState(false);
    
    const [targetAudience, setTargetAudience] = useState<TargetAudience>('General Public');
    const [desiredTone, setDesiredTone] = useState<DesiredTone>('Friendly & Approachable');
    const [relationship, setRelationship] = useState<Relationship>('First Interaction');
    const [warmthIntensity, setWarmthIntensity] = useState<WarmthIntensity>('Moderate Warmth');
    
    const canGenerate = (usesLeft === 'Unlimited' || usesLeft > 0) && input.trim();

    const parseOutput = useCallback((text: string): ParsedOutput | null => {
        try {
            const getSection = (start: string, end: string, source = text) => {
                const regex = new RegExp(`${start}([\\s\\S]*?)(?=${end}|$)`, 'im');
                const match = source.match(regex);
                return match ? match[1].trim() : '';
            };

            const versionsText = getSection('❤️ \\*\\*HUMANIZED VERSIONS:\\*\\*', '📊 \\*\\*ENHANCEMENT EFFECTIVENESS METRICS:\\*\\*');
            const versionBlocks = versionsText.split('---').filter(b => b.trim());

            const versions: Version[] = versionBlocks.map(block => {
                const titleMatch = block.match(/## (.*?)\n/);
                const title = titleMatch ? titleMatch[1].replace(/[🎯🤗✨*]/g, '').trim() : 'Humanized Version';
                const contentMatch = block.match(/"([\s\\S]*?)"/);
                const content = contentMatch ? contentMatch[1] : '';
                const analysis = getSection('\\*\\*Warmth Analysis:\\*\\*', '\\*\\*Key Transformations:\\*\\*', block);
                const transformations = getSection('\\*\\*Key Transformations:\\*\\*', '$', block);

                return { title, content, analysis, transformations };
            });

            if (versions.length === 0 || versions.every(v => !v.content)) {
                return null;
            }

            return {
                warmthAnalysis: getSection('\\*\\*WARMTH & RELATABILITY ANALYSIS:\\*\\*', '❤️ \\*\\*HUMANIZED VERSIONS:\\*\\*'),
                versions,
                effectivenessMetrics: getSection('📊 \\*\\*ENHANCEMENT EFFECTIVENESS METRICS:\\*\\*', '🧠 \\*\\*PSYCHOLOGICAL IMPACT ANALYSIS:\\*\\*'),
                psychologicalImpact: getSection('🧠 \\*\\*PSYCHOLOGICAL IMPACT ANALYSIS:\\*\\*', '🔧 \\*\\*HUMANIZATION TECHNIQUES APPLIED:\\*\\*'),
                techniques: getSection('🔧 \\*\\*HUMANIZATION TECHNIQUES APPLIED:\\*\\*', '$'),
            };
        } catch (e) {
            console.error("Failed to parse Human Warmth output:", e);
            return null;
        }
    }, []);

    const getPrompt = useCallback(() => {
        return HUMAN_WARMTH_PROMPT
            .replace('{ORIGINAL_TEXT}', input)
            .replace('{TARGET_AUDIENCE}', targetAudience)
            .replace('{DESIRED_TONE}', desiredTone)
            .replace('{RELATIONSHIP}', relationship)
            .replace('{WARMTH_INTENSITY}', warmthIntensity);
    }, [input, targetAudience, desiredTone, relationship, warmthIntensity]);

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
            const parsed = parseOutput(result);
            setParsedOutput(parsed);

            if (usesLeft !== 'Unlimited') decrementUse();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred');
        } finally {
            setIsLoading(false);
        }
    }, [canGenerate, getPrompt, decrementUse, usesLeft, module.name, userId, parseOutput]);

    const formatContent = (text: string): { __html: string } => {
        if (!text) return { __html: '' };
        return { __html: text
            .replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-text-primary dark:text-d-text-primary">$1</strong>')
            .replace(/•\s*(.*$)/gm, '<li class="ml-4 list-disc">$1</li>')
            .replace(/^- (.*$)/gm, '<li class="ml-4 list-disc">$1</li>')
            .replace(/\n/g, '<br />')
            .replace(/<br \/>\s*<li/g, '<li')
        };
    };

    const VersionCard: React.FC<{ version: Version }> = ({ version }) => {
        const [copySuccess, setCopySuccess] = useState(false);
        const handleCopy = () => {
            if (!version.content) return;
            navigator.clipboard.writeText(version.content).then(() => {
                setCopySuccess(true);
                setTimeout(() => setCopySuccess(false), 2000);
            });
        };

        if (!version.content) return null;
        return (
            <div className="bg-base-200 dark:bg-d-base-200 p-4 rounded-lg border border-base-300 dark:border-d-base-300 relative space-y-4">
                <div className="flex justify-between items-start">
                    <h4 className="font-bold text-lg text-text-primary dark:text-d-text-primary">{version.title}</h4>
                    <button onClick={handleCopy} className="p-2 rounded-lg bg-base-300 dark:bg-d-base-300 hover:bg-brand-primary text-text-secondary dark:text-d-text-secondary hover:text-white transition-colors" aria-label={`Copy ${version.title}`}>
                        {copySuccess ? 'Copied!' : <CopyIcon className="h-5 w-5" />}
                    </button>
                </div>
                <p className="text-text-primary dark:text-d-text-primary mt-2 text-base leading-relaxed">{version.content}</p>
                <Accordion title="Analysis & Transformations">
                    <div className="whitespace-pre-wrap" dangerouslySetInnerHTML={formatContent(`**Warmth Analysis:**\n${version.analysis}\n\n**Key Transformations:**\n${version.transformations}`)} />
                </Accordion>
            </div>
        );
    };

    const commonTextareaClasses = "w-full min-h-[200px] p-4 bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-primary text-text-primary dark:text-d-text-primary transition-colors";
    const commonInputClasses = "w-full p-2 bg-base-200 dark:bg-d-base-200 border border-base-300 dark:border-d-base-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-primary text-text-primary dark:text-d-text-primary transition-colors";
    const commonLabelClasses = "block text-sm font-medium text-text-secondary dark:text-d-text-secondary mb-1";

    return (
        <div className="max-w-7xl mx-auto flex flex-col gap-8 animate-fade-in">
            <div className="text-center">
                <h2 className="text-3xl font-bold text-text-primary dark:text-d-text-primary font-heading">{module.name}</h2>
                <p className="text-md text-text-secondary dark:text-d-text-secondary mt-2">{module.description}</p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <div className="space-y-4">
                    <textarea value={input} onChange={e => setInput(e.target.value)} placeholder="Enter text to humanize..." className={commonTextareaClasses} />
                    
                    <div className="bg-base-200/50 dark:bg-d-base-200/50 p-4 rounded-lg space-y-4 border border-base-300 dark:border-d-base-300">
                        <h3 className="font-semibold text-text-primary dark:text-d-text-primary">Humanization Parameters</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className={commonLabelClasses}>Target Audience</label>
                                <select value={targetAudience} onChange={e => setTargetAudience(e.target.value as TargetAudience)} className={commonInputClasses}>
                                    <option>General Public</option><option>Customers</option><option>Colleagues</option><option>Friends & Family</option>
                                </select>
                            </div>
                            <div>
                                <label className={commonLabelClasses}>Desired Tone</label>
                                <select value={desiredTone} onChange={e => setDesiredTone(e.target.value as DesiredTone)} className={commonInputClasses}>
                                    <option>Friendly & Approachable</option><option>Empathetic & Caring</option><option>Enthusiastic & Positive</option><option>Authentic & Genuine</option>
                                </select>
                            </div>
                            <div>
                                <label className={commonLabelClasses}>Relationship</label>
                                <select value={relationship} onChange={e => setRelationship(e.target.value as Relationship)} className={commonInputClasses}>
                                    <option>First Interaction</option><option>Ongoing Relationship</option><option>Familiar Acquaintances</option>
                                </select>
                            </div>
                            <div>
                                <label className={commonLabelClasses}>Warmth Intensity</label>
                                <select value={warmthIntensity} onChange={e => setWarmthIntensity(e.target.value as WarmthIntensity)} className={commonInputClasses}>
                                    <option>Subtle Touch</option><option>Moderate Warmth</option><option>Very Personable</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    <button onClick={handleGenerate} disabled={isLoading || !canGenerate} className="w-full flex justify-center items-center px-6 py-3 border border-transparent text-base font-medium rounded-xl shadow-sm text-white bg-brand-primary hover:bg-gradient-to-r hover:from-brand-primary hover:to-accent disabled:bg-base-300 dark:disabled:bg-d-base-300 disabled:cursor-not-allowed disabled:text-text-secondary dark:disabled:text-d-text-secondary transition-all duration-300">
                        {isLoading ? <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> : null}
                        {isLoading ? 'Adding Warmth...' : (isQueued ? 'Request Queued' : 'Add Human Warmth')}
                    </button>
                    {isQueued && <p className="text-center text-accent text-sm mt-2">You're offline. Request will be processed when you reconnect.</p>}
                    {!canGenerate && !isQueued && <p className="text-center text-yellow-500 text-sm mt-2">Please provide text to humanize.</p>}
                </div>
                <div className="bg-base-200/50 dark:bg-d-base-200/50 rounded-lg p-4 min-h-[500px] overflow-y-auto">
                    {isLoading && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Adding a human touch...</p>}
                    {!isLoading && !output && <p className="text-text-secondary dark:text-d-text-secondary text-center p-8">Your humanized versions and analysis will appear here.</p>}
                    {parsedOutput ? (
                        <div className="space-y-6">
                            <div className="space-y-4">
                                <h3 className="text-xl font-bold text-text-primary dark:text-d-text-primary font-heading">Humanized Versions</h3>
                                {parsedOutput.versions.map((version, index) => <VersionCard key={index} version={version} />)}
                            </div>
                            <div className="space-y-2 pt-4">
                                <h3 className="text-xl font-bold text-text-primary dark:text-d-text-primary font-heading mb-2">Analysis & Insights</h3>
                                <Accordion title="Warmth & Relatability Analysis" defaultOpen={true}><div className="whitespace-pre-wrap" dangerouslySetInnerHTML={formatContent(parsedOutput.warmthAnalysis)}/></Accordion>
                                <Accordion title="Effectiveness Metrics"><div className="whitespace-pre-wrap" dangerouslySetInnerHTML={formatContent(parsedOutput.effectivenessMetrics)}/></Accordion>
                                <Accordion title="Psychological Impact"><div className="whitespace-pre-wrap" dangerouslySetInnerHTML={formatContent(parsedOutput.psychologicalImpact)}/></Accordion>
                                <Accordion title="Techniques Applied"><div className="whitespace-pre-wrap" dangerouslySetInnerHTML={formatContent(parsedOutput.techniques)}/></Accordion>
                            </div>
                        </div>
                    ) : ( !isLoading && output && <div className="p-2"><h3 className="text-lg font-semibold text-error mb-2">Could not parse AI response.</h3><p className="text-sm text-text-secondary dark:text-d-text-secondary mb-4">Displaying raw output:</p><pre className="whitespace-pre-wrap text-xs">{output}</pre></div> )}
                </div>
            </div>
            {error && <div className="max-w-7xl mx-auto mt-6 text-center bg-error/20 text-error p-4 rounded-lg">{error}</div>}
        </div>
    );
};

export default HumanWarmthView;