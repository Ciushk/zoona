'use client';

import {
  Baby,
  Bike,
  Briefcase,
  Car,
  Home,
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
