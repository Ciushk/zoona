'use client';

import {
  Baby,
  BedDouble,
  Bike,
  BookOpen,
  Briefcase,
  Car,
  Compass,
  Home,
  Palette,
  PawPrint,
  Shirt,
  Smartphone,
  Sofa,
  Sparkles,
  Tag,
  Tractor,
  Wrench,
} from 'lucide-react';

export function CategoryIcon({ name, className = 'h-5 w-5' }: { name: string; className?: string }) {
  switch (name) {
    case 'Car':
      return <Car className={className} />;
    case 'Home':
      return <Home className={className} />;
    case 'Smartphone':
      return <Smartphone className={className} />;
    case 'Sofa':
      return <Sofa className={className} />;
    case 'Shirt':
      return <Shirt className={className} />;
    case 'Wrench':
      return <Wrench className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'Baby':
      return <Baby className={className} />;
    case 'Bike':
      return <Bike className={className} />;
    case 'BookOpen':
      return <BookOpen className={className} />;
    case 'Palette':
      return <Palette className={className} />;
    case 'Compass':
      return <Compass className={className} />;
    case 'BedDouble':
      return <BedDouble className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'PawPrint':
      return <PawPrint className={className} />;
    case 'Tractor':
      return <Tractor className={className} />;
    default:
      return <Tag className={className} />;
  }
}
