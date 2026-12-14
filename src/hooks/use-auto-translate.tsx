import { useEffect, useRef } from 'react';
import { useTranslation } from '@/contexts/TranslationContext';

const TRANSLATED_ATTR = 'data-translated';

type TextNodeItem = {
  node: Node;
  parent: HTMLElement;
  originalRaw: string;
  leading: string;
  trailing: string;
  originalCore: string;
};

export function useAutoTranslate(containerRef?: React.RefObject<HTMLElement>) {
  const { currentLanguage, translateTexts, isTranslating } = useTranslation();
  const processingRef = useRef(false);
  const translationTimeoutRef = useRef<NodeJS.Timeout>();

  // Store original text PER text node.
  // Important: storing per parent (e.g., <p>) corrupts rich content where a single parent
  // contains multiple text nodes separated by <br> (MCQ options), causing duplication.
  const originalTextByNodeRef = useRef<WeakMap<Node, string>>(new WeakMap());

  useEffect(() => {
    if (isTranslating) return;

    const translatePage = async () => {
      if (processingRef.current) return;
      processingRef.current = true;

      try {
        const container = containerRef?.current || document.body;
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
          acceptNode: (node) => {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;

            if (
              parent.tagName === 'SCRIPT' ||
              parent.tagName === 'STYLE' ||
              parent.tagName === 'NOSCRIPT' ||
              parent.closest('[data-no-translate]')
            ) {
              return NodeFilter.FILTER_REJECT;
            }

            const core = node.textContent?.trim();
            if (!core || core.length < 2) return NodeFilter.FILTER_REJECT;

            return NodeFilter.FILTER_ACCEPT;
          },
        });

        const originalTextByNode = originalTextByNodeRef.current;
        const textNodes: TextNodeItem[] = [];

        let node: Node | null;
        while ((node = walker.nextNode())) {
          const parent = node.parentElement;
          if (!parent) continue;

          const currentRaw = node.textContent ?? '';

          // Persist the first-seen raw text so we can restore later.
          // Use raw (not trim) to preserve leading/trailing spaces (prevents `Q1.Find`).
          if (!originalTextByNode.has(node)) {
            originalTextByNode.set(node, currentRaw);
          }

          const originalRaw = originalTextByNode.get(node) ?? currentRaw;
          const originalCore = originalRaw.trim();
          if (!originalCore || originalCore.length < 2) continue;

          const leading = originalRaw.match(/^\s*/)?.[0] ?? '';
          const trailing = originalRaw.match(/\s*$/)?.[0] ?? '';

          textNodes.push({ node, parent, originalRaw, leading, trailing, originalCore });
        }

        if (textNodes.length === 0) return;

        // If English, restore originals ONLY where needed.
        if (currentLanguage === 'en') {
          textNodes.forEach(({ node, parent, originalRaw }) => {
            if (originalRaw && node.textContent !== originalRaw) {
              node.textContent = originalRaw;
            }
            // Clear marker so future translations can re-apply cleanly
            parent.removeAttribute(TRANSLATED_ATTR);
          });
          return;
        }

        const textsToTranslate = textNodes.map((t) => t.originalCore);
        const translations = await translateTexts(textsToTranslate);

        textNodes.forEach(({ node, parent, leading, trailing }, index) => {
          const translation = translations[index];
          if (!translation) return;

          const translatedRaw = `${leading}${translation}${trailing}`;
          if (node.textContent !== translatedRaw) {
            node.textContent = translatedRaw;
            parent.setAttribute(TRANSLATED_ATTR, currentLanguage);
          }
        });
      } catch (error) {
        console.error('Auto-translate error:', error);
      } finally {
        processingRef.current = false;
      }
    };

    translatePage();

    // Observe dynamic content with enhanced CMS article detection
    const container = containerRef?.current || document.body;
    const observer = new MutationObserver((mutations) => {
      // Skip mutations inside data-no-translate elements
      const filteredMutations = mutations.filter((mutation) => {
        const target = mutation.target as HTMLElement;
        return !target.closest?.('[data-no-translate]');
      });

      if (filteredMutations.length === 0) return;
      let hasNewContent = false;
      let hasCMSContent = false;

      for (const mutation of filteredMutations) {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach((n) => {
            if (n.nodeType === Node.ELEMENT_NODE) {
              const element = n as HTMLElement;

              if (
                element.matches?.('.article-content') ||
                element.matches?.('#cms-article') ||
                element.matches?.('article') ||
                element.matches?.('main') ||
                element.querySelector?.('.article-content') ||
                element.querySelector?.('#cms-article') ||
                element.querySelector?.('article')
              ) {
                hasCMSContent = true;
              }

              hasNewContent = true;
            } else if (n.nodeType === Node.TEXT_NODE) {
              hasNewContent = true;
            }
          });
        } else if (mutation.type === 'characterData') {
          hasNewContent = true;
        }
      }

      if (hasNewContent && !processingRef.current) {
        if (translationTimeoutRef.current) {
          clearTimeout(translationTimeoutRef.current);
        }

        const delay = hasCMSContent ? 300 : 500;
        translationTimeoutRef.current = setTimeout(() => {
          translatePage();
        }, delay);
      }
    });

    observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      if (translationTimeoutRef.current) {
        clearTimeout(translationTimeoutRef.current);
      }
    };
  }, [currentLanguage, translateTexts, isTranslating, containerRef]);
}

