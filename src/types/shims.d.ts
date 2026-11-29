// The build sandbox has no @types/react (no registry access). Loose shims keep `tsc` usable here.
// After a real `npm install`, delete this file and rely on @types/react / @types/node.
declare module 'react' {
  export const useState: any, useEffect: any, useRef: any, useCallback: any, useMemo: any,
    useSyncExternalStore: any, StrictMode: any, Component: any;
  export type ReactNode = any;
}
declare module 'react/jsx-runtime';
declare module 'react-dom/client';
declare namespace JSX { interface IntrinsicElements { [k: string]: any } interface Element {} }
declare const process: { argv: string[]; exit(c?: number): never; env: Record<string, string | undefined> };
declare module '*.css';
