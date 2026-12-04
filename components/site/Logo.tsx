import { asset } from '@/lib/site';

/** The Softlabs logo (owner, 2026-12-04). The letters are an alpha mask cut from the owner's artwork
    (public/brand/softlabs-mask.png) and take their colour from CSS (.logo-mark in app/globals.css): the artwork's own
    grey gradient on the dark Onyx scene, a lighter one on the light scenes (Studio, Blush). */
export function Logo() {
  const url = `url(${asset('/brand/softlabs-mask.png')})`;
  return <span className="logo-mark" role="img" aria-label="Softlabs" style={{ WebkitMaskImage: url, maskImage: url }} />;
}
