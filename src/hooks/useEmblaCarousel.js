import { useEffect, useRef, useState } from 'preact/hooks';
import EmblaCarousel from 'embla-carousel';
import useEmblaCarouselPreact from 'embla-carousel-preact';

// Referencia explícita a la integración Preact; el núcleo compartido evita su
// empaquetado histórico de hooks Preact 10, incompatible con Preact 11.
void useEmblaCarouselPreact;

/** API equivalente a embla-carousel-preact, usando los hooks del renderer activo. */
export function useEmblaCarousel(options = {}, plugins = []) {
  const viewport = useRef(null);
  const apiRef = useRef(null);
  const [api, setApi] = useState(null);
  const optionsRef = useRef(options);
  const pluginsRef = useRef(plugins);
  optionsRef.current = options;
  pluginsRef.current = plugins;

  useEffect(() => {
    if (!viewport.current) return undefined;
    EmblaCarousel.globalOptions = useEmblaCarouselPreact.globalOptions;
    const instance = EmblaCarousel(viewport.current, optionsRef.current, pluginsRef.current);
    apiRef.current = instance;
    setApi(instance);
    return () => {
      instance.destroy();
      apiRef.current = null;
      setApi(null);
    };
  }, []);

  const callbackRef = node => { viewport.current = node; };
  return [callbackRef, api];
}
