import React from 'react';

const CharacterSpacingIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 8.25h13.5m-13.5 7.5h13.5m-1.5-15l-3.75 15m-2.25-15l-3.75 15M3 3h2" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 3h-2" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 21h2" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21h-2" />
  </svg>
);

export default CharacterSpacingIcon;