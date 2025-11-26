import React from 'react';

const PaintBrushIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.475 2.118S3.75 21 3.75 21h4.218a2.25 2.25 0 012.118-2.475c.345-.09.67-.218 1-.362m9.53-16.122a3 3 0 00-5.78-1.128 2.25 2.25 0 01-2.475-2.118S10.25 3 10.25 3h4.218a2.25 2.25 0 012.118 2.475c.345.09.67.218 1 .362m-9.53 16.122l1.53-1.53a2.25 2.25 0 013.182 0l2.682 2.682a2.25 2.25 0 010 3.182l-1.53 1.53m-6.364-6.364l1.53-1.53a2.25 2.25 0 013.182 0l2.682 2.682a2.25 2.25 0 010 3.182l-1.53 1.53m-6.364-6.364l-1.53 1.53a2.25 2.25 0 00-3.182 0l-2.682-2.682a2.25 2.25 0 000-3.182l1.53-1.53" />
  </svg>
);

export default PaintBrushIcon;