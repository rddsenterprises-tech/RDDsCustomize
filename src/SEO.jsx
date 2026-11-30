import { useEffect } from 'react';

const BASE = 'https://rddscustomize.vercel.app';
const pages = {
  '/': ['Personalized Gifts, Neon Signs & Custom Décor in Pakistan | RDDS Customized', 'Shop personalized gifts, custom neon signs, LED lighting, photo frames and wall décor at RDDS Customized. Made around your ideas with delivery across Pakistan.'],
  '/shop': ['Shop All Customized Gifts & Décor in Pakistan | RDDS Customized', 'Explore the RDDS Customized collection of personalized gifts, neon signs, LED lights, photo frames, wall décor and custom apparel.'],
  '/design-your-own': ['Design Your Own Custom Neon & Personalized Gifts | RDDS Customized', 'Create a custom name neon, acrylic design or personalized gift. Choose your material, colour and wording, then share your idea with RDDS Customized.'],
  '/about': ['About RDDS Customized | Personalized Products Made with Care', 'Learn how RDDS Customized turns your names, photos and ideas into thoughtful personalized gifts, custom neon signs and décor delivered across Pakistan.'],
  '/contact': ['Contact RDDS Customized | Custom Orders & Product Help', 'Have an idea for a personalized gift, neon sign or custom décor? Contact RDDS Customized for product guidance, customization and delivery information.'],
  '/personalized-gifts': ['Personalized Gifts in Pakistan | Custom Name Gifts | RDDS Customized', 'Discover personalized gifts made around names, memories and special moments. Find thoughtful custom gift ideas with delivery across Pakistan.'],
  '/neon-signs': ['Custom Neon Signs in Pakistan | Name & LED Neon | RDDS Customized', 'Explore custom neon signs for names, rooms, events and businesses. Share your wording, preferred colour and design idea with RDDS Customized.'],
  '/led-lighting': ['LED Lighting & Custom Light Décor in Pakistan | RDDS Customized', 'Browse LED lighting and custom light décor to add a personal touch to your room, workspace or special event.'],
  '/wall-decor': ['Custom Wall Décor in Pakistan | Personalized Wall Art | RDDS Customized', 'Find personalized wall décor and custom designs to make your home or workspace feel uniquely yours.'],
  '/photo-frames': ['Personalized Photo Frames in Pakistan | Custom Frames | RDDS Customized', 'Turn favourite memories into personalized photo frames and thoughtful keepsakes, customized around your special moments.'],
  '/custom-apparel': ['Custom Apparel in Pakistan | Personalized Clothing | RDDS Customized', 'Explore custom apparel and personalized clothing ideas made around your style, names and designs.']
};

export default function SEO({ path = window.location.pathname, title, description, structuredData }) {
  useEffect(() => {
    const cleanPath = path.endsWith('/') && path !== '/' ? path.slice(0, -1) : (path || '/');
    const defaults = pages[cleanPath] || ['RDDS Customized | Personalized Gifts & Custom Décor', 'Personalized gifts, custom neon signs and décor made around your ideas. Delivery across Pakistan.'];
    const pageTitle = title || defaults[0];
    const pageDescription = description || defaults[1];
    document.title = pageTitle;
    const setMeta = (key, value, attr = 'name') => {
      let node = document.head.querySelector(`meta[${attr}="${key}"]`);
      if (!node) { node = document.createElement('meta'); node.setAttribute(attr, key); document.head.appendChild(node); }
      node.setAttribute('content', value);
    };
    setMeta('description', pageDescription);
    setMeta('robots', 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1');
    setMeta('og:type', 'website', 'property');
    setMeta('og:site_name', 'RDDS Customized', 'property');
    setMeta('og:title', pageTitle, 'property');
    setMeta('og:description', pageDescription, 'property');
    setMeta('og:url', BASE + cleanPath, 'property');
    setMeta('og:image', BASE + '/og-image.jpg', 'property');
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', pageTitle);
    setMeta('twitter:description', pageDescription);
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
    canonical.href = BASE + cleanPath;
    const org = {
      '@context': 'https://schema.org', '@type': 'Store', name: 'RDDS Customized',
      url: BASE, description: 'Personalized gifts, custom neon signs, LED lighting and wall décor.',
      areaServed: { '@type': 'Country', name: 'Pakistan' },
      brand: { '@type': 'Brand', name: 'RDDS Customized' }
    };
    const schema = structuredData || org;
    let script = document.getElementById('rdds-seo-schema');
    if (!script) { script = document.createElement('script'); script.id = 'rdds-seo-schema'; script.type = 'application/ld+json'; document.head.appendChild(script); }
    script.textContent = JSON.stringify(schema);
  }, [path, title, description, structuredData]);
  return null;
}
