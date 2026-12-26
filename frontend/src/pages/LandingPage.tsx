import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Navbar from '../components/NavBar';
import Hero from '../components/Hero';
import FeaturedCourses from '../components/landing/FeaturedCourses';
import TeacherShowcase from '../components/landing/TeacherShowcase';
import PostShowcase from '../components/landing/PostShowcase';
import Footer from '../components/Footer';

export default function LandingPage() {
  const location = useLocation();
  const [featuredCoursesSettled, setFeaturedCoursesSettled] = useState(false);
  const handleFeaturedCoursesSettled = useCallback(() => setFeaturedCoursesSettled(true), []);

  useEffect(() => {
    const sectionId = location.hash.slice(1);
    if (!sectionId) return;
    if (sectionId === 'teachers' && !featuredCoursesSettled) return;

    const section = document.getElementById(sectionId);
    const headingId = section?.getAttribute('aria-labelledby');
    if (!headingId) return;

    document.getElementById(headingId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [featuredCoursesSettled, location.hash]);

  return (
    <div className="min-h-screen bg-[#f6f8f7] dark:bg-ink-950">
      <a
        className="fixed left-4 top-0 z-[10000] -translate-y-[120%] bg-[#17201f] px-4 py-3 text-white focus:translate-y-2"
        href="#main-content"
      >
        Bỏ qua điều hướng
      </a>
      <Navbar />
      <main id="main-content">
        <Hero />
        <FeaturedCourses onSettled={handleFeaturedCoursesSettled} />
        <TeacherShowcase />
        <PostShowcase />
      </main>
      <Footer />
    </div>
  );
}
