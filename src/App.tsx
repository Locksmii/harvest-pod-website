import { useEffect } from 'react';
import { initSite } from './lib/site';
import { Nav } from './components/Nav';
import { Hero } from './components/Hero';
import { Story } from './components/Story';
import { About } from './components/About';
import { Dashboard } from './components/Dashboard';
import { Impact } from './components/Impact';
import { Projects } from './components/Projects';
import { Partner } from './components/Partner';
import { Footer } from './components/Footer';

export function App() {
  // Runs once the whole page is on screen: the 3D scene, smooth scroll and scroll animations.
  useEffect(() => initSite(), []);

  return (
    <>
      <canvas id="webgl" aria-hidden="true"></canvas>
      <div className="cursor" aria-hidden="true"></div>
      <div className="progress" aria-hidden="true"><span></span></div>

      <Nav />
      <main>
        <Hero />
        <Story />
        <About />
        <Dashboard />
        <Impact />
        <Projects />
        <Partner />
      </main>
      <Footer />
    </>
  );
}
