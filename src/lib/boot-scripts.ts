// Tiny inline scripts that run before first paint (see app/layout.tsx).
// Kept in a plain module: values exported from 'use client' files become client references on the server.
import { LANG_STORAGE_KEY } from '@/lib/i18n/core';

/** Keeps html[lang] correct and avoids a flash of Mongolian when English is stored. */
export const LANG_BOOT_SCRIPT = `try{var l=localStorage.getItem('${LANG_STORAGE_KEY}');if(l==='en'){var d=document.documentElement;d.lang='en';d.classList.add('lang-wait');setTimeout(function(){d.classList.remove('lang-wait')},1500)}}catch(e){}`;

/** Enables motion styles unless the user prefers reduced motion (content is never hidden without it). */
export const MOTION_BOOT_SCRIPT = `try{if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('motion')}catch(e){}`;
