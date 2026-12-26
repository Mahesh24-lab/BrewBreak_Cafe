import React, { useState } from 'react';
import { Heart, Coffee, Users, Quote, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import { VintageDivider } from './BrandIllustrations';

export default function AboutSection() {
  const [shriramExpanded, setShriramExpanded] = useState(false);
  const pillars = [
    {
      icon: Coffee,
      title: 'Small-Batch Craft',
      text: 'Every espresso shot, cold brew, and thickshake is prepared fresh to order with rich ingredients.',
    },
    {
      icon: Users,
      title: 'Warm Community',
      text: 'Designed for college breaks, catch-ups with friends, and peaceful solo coffee corners.',
    },
    {
      icon: Heart,
      title: 'Made With Love',
      text: 'From grilled sandwiches to velvety tiramisu, every plate carries our signature Brew Break care.',
    },
  ];

  return (
    <section
      id="about"
      className="scroll-mt-20 py-16 sm:py-24 bg-cream-secondary/75 border-t border-vintage-border"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
          <p className="font-script text-caramel text-2xl sm:text-3xl">Our Story</p>
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-extrabold text-coffee-primary leading-tight mt-1">
            More Than Just Coffee, It&apos;s a Brew Break.
          </h2>
          <div className="max-w-xs mx-auto mt-2">
            <VintageDivider />
          </div>
          <p className="mt-3 text-sm sm:text-base text-choco-dark/80 leading-relaxed">
            Come for the coffee. Stay for the vibes. Here&apos;s how one casual ride turned into
            Brew Break.
          </p>
        </div>

        {/* Bento Card Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          {/* Bento Card 1: Team / Founder Photo */}
          <div className="lg:col-span-7 vintage-card rounded-3xl p-2.5 sm:p-3">
            <div className="relative overflow-hidden rounded-2xl w-full h-72 sm:h-96 lg:h-full lg:min-h-[420px] bg-choco-dark">
              <img
                src="/founder-story.jpg"
                alt="Brew Break founders and team holding the menu and Brew Break board"
                className="w-full h-full object-cover object-top block"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-choco-dark/90 via-choco-dark/45 to-transparent p-4 sm:p-5 flex items-end justify-between gap-3">
                <div>
                  <p className="font-script text-caramel text-xl sm:text-2xl leading-none">
                    Where it all began
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-cream-primary mt-1">
                    Brew Break • Estd. 2026
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cream-card/95 text-coffee-primary text-[11px] font-bold shrink-0 shadow-sm">
                  <Sparkles className="w-3 h-3 text-caramel" />
                  Our Journey
                </span>
              </div>
            </div>
          </div>

          {/* Bento Card 2: Founder's Note */}
          <div className="lg:col-span-5 vintage-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
            <div>
              <div className="flex items-center justify-between gap-2 mb-5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cream-secondary border border-vintage-border text-[11px] font-bold uppercase tracking-wider text-coffee-primary">
                  <Quote className="w-3.5 h-3.5 text-caramel" />
                  Founder&apos;s Note
                </span>
                <Quote className="w-8 h-8 text-caramel/30 shrink-0" />
              </div>

              <div className="space-y-4 text-sm sm:text-[15px] text-choco-dark/90 leading-relaxed">
                <p>
                  As far as I remember, Brew Break started with a random chit-chat with Aditya
                  while riding on a scooty. Just a casual conversation where we thought,{' '}
                  <span className="font-semibold text-coffee-primary">
                    &ldquo;Can we really start our own business?&rdquo;
                  </span>
                </p>
                <p>
                  And today, we&apos;re actually making it happen! Never thought that one random
                  conversation would turn into something real. Honestly, it&apos;s a proper
                  dream-come-true moment.
                </p>
                <p className="font-serif italic text-base sm:text-lg text-coffee-primary font-semibold">
                  From a random scooty conversation to building something of our own. That&apos;s
                  Brew Break!
                </p>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-vintage-border/80 flex items-center justify-between gap-3">
              <div>
                <p className="font-serif font-extrabold text-base sm:text-lg text-coffee-primary leading-tight">
                  — Mahesh S. Wadibhasme
                </p>
                <p className="text-[11px] uppercase tracking-widest font-semibold text-caramel mt-0.5">
                  Founder, Brew Break
                </p>
              </div>

            </div>
          </div>

          {/* Bento Row 2: Aditya's Founder Note + Season 2 Highlight Card */}
          <div className="lg:col-span-8 vintage-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
            <div>
              <div className="flex items-center mb-5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cream-secondary border border-vintage-border text-[11px] font-bold uppercase tracking-wider text-coffee-primary">
                  <Quote className="w-3.5 h-3.5 text-caramel" />
                  Founder&apos;s Note
                </span>
              </div>

              <div className="space-y-4 text-sm sm:text-[15px] text-choco-dark/90 leading-relaxed">
                <p>
                  I still remember those scooty rides when we used to explore the city together.
                  One day, we saw cafés handling 300–400 orders a day and wondered:{' '}
                  <span className="font-serif italic font-semibold text-coffee-primary">
                    &ldquo;If they can do it, what&apos;s stopping us?&rdquo;
                  </span>{' '}
                  We are engineers, and coming from a family with a strong business background, I
                  always wanted to build something of my own.
                </p>
                <p>
                  <span className="font-semibold text-coffee-primary">
                    And that&apos;s how Brew Break was born.
                  </span>{' '}
                  We started small with a limited menu and a little cart, but a big dream.
                </p>
                <p>
                  Today, we&apos;ve grown a little, but our dream is much bigger — to see Brew Break
                  become a recognised brand beyond our college. Thank you for being part of our
                  journey!
                </p>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-vintage-border/80">
              <div>
                <p className="font-serif font-extrabold text-base sm:text-lg text-coffee-primary leading-tight">
                  - Aditya P. Giradkar
                </p>
                <p className="text-[11px] uppercase tracking-widest font-semibold text-caramel mt-0.5">
                  Founder, Brew Break
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 bg-choco-dark text-cream-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between text-center shadow-vintage">
            <div className="space-y-2">
              <p className="font-script text-caramel text-3xl sm:text-4xl">Since 2026</p>
              <p className="font-serif font-bold text-xl text-cream-primary">
                Crafted Coffee Vibes
              </p>
              <p className="text-xs sm:text-sm text-cream-primary/75 leading-relaxed">
                From college memories &amp; a scooty ride idea to Season 2 — serving your favorite
                café break.
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-caramel/30">
              <p className="text-[11px] uppercase tracking-[0.2em] font-bold text-caramel mb-3">
                The Season 2 Crew
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {['Aditya', 'Mahesh', 'Shriram', 'Ekta', 'Vansh'].map((name) => (
                  <span
                    key={name}
                    className="px-3 py-1 rounded-full bg-cream-card/10 border border-caramel/35 text-xs font-semibold text-cream-primary"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Bento Row 3: Shriram's Co-Founder Note (with Read more / Read less) */}
          <div className="lg:col-span-12 vintage-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
            <div>
              <div className="flex items-center mb-5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cream-secondary border border-vintage-border text-[11px] font-bold uppercase tracking-wider text-coffee-primary">
                  <Quote className="w-3.5 h-3.5 text-caramel" />
                  Co-Founder&apos;s Note
                </span>
              </div>

              <div className="relative">
                <div className="space-y-3.5 text-sm sm:text-[15px] text-choco-dark/90 leading-relaxed">
                  <p>
                    Every journey has a beginning, and ours is rooted in friendship, shared
                    experiences and a willingness to try something different.
                  </p>
                  <p>
                    The three of us — Aditya, Mahesh and I — have been together since the very
                    beginning, through the ups, downs, madness and everything in between. From
                    skits, fashion shows and anchoring to various other college activities,
                    we&apos;ve always believed in exploring opportunities beyond academics.
                  </p>

                  {shriramExpanded && (
                    <>
                      <p>
                        Last year, that spirit led us to something new — Brew Break. What started as
                        an idea became something we could proudly call our own.
                      </p>
                      <p>
                        Now, we&apos;re back with Season 2, bigger as a team, with Ekta and Vansh
                        joining us. Together, we aim to bring our ideas to life, create memorable
                        experiences and give people something to enjoy.
                      </p>
                      <p>
                        For us, the scale of a venture has never defined the effort we put into it.
                        Big or small, we believe in giving it our absolute best.
                      </p>

                      <blockquote className="my-4 rounded-2xl bg-cream-secondary border-l-4 border-caramel px-4 sm:px-5 py-3.5 font-serif italic text-base sm:text-lg text-coffee-primary font-semibold">
                        &ldquo;Money is expensive, but effort is free. And perhaps, that&apos;s what
                        makes us rich.&rdquo;
                      </blockquote>

                      <p>
                        We may not have everything figured out, but our commitment, sincerity and
                        willingness to give our maximum will always remain.
                      </p>
                    </>
                  )}
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => setShriramExpanded((prev) => !prev)}
                    aria-expanded={shriramExpanded}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-cream-secondary border border-vintage-border text-xs font-bold text-coffee-primary hover:bg-choco-dark hover:text-cream-card hover:border-choco-dark transition-all"
                  >
                    {shriramExpanded ? (
                      <>
                        Read less
                        <ChevronUp className="w-3.5 h-3.5" />
                      </>
                    ) : (
                      <>
                        Read more
                        <ChevronDown className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-vintage-border/80">
              <div>
                <p className="font-serif font-extrabold text-base sm:text-lg text-coffee-primary leading-tight">
                  - Shriram M. Hatwar
                </p>
                <p className="text-[11px] uppercase tracking-widest font-semibold text-caramel mt-0.5">
                  CO-Founder, Brew Break
                </p>
              </div>
            </div>
          </div>

          {/* Bento Row 4: 3 Craft Pillars */}
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="lg:col-span-4 vintage-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between"
              >
                <div className="w-10 h-10 rounded-2xl bg-cream-secondary border border-vintage-border flex items-center justify-center text-coffee-primary mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-coffee-primary text-base">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-choco-dark/75 mt-1.5 leading-relaxed">
                    {item.text}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
