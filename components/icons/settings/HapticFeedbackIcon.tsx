import React from 'react';

const HapticFeedbackIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18h3" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h.007v.008H3.75V6.75zm.75 0h.007v.008H4.5V6.75zm15 0h.007v.008H19.5V6.75zm.75 0h.007v.008H20.25V6.75zM3.75 12h.007v.008H3.75V12zm.75 0h.007v.008H4.5V12zm15 0h.007v.008H19.5V12zm.75 0h.007v.008H20.25V12zM3.75 17.25h.007v.008H3.75v-.008zm.75 0h.007v.008H4.5v-.008zm15 0h.007v.008H19.5v-.008zm.75 0h.007v.008H20.25v-.008z" />
  </svg>
);

export default HapticFeedbackIcon;