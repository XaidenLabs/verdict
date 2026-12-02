import { SiteHeader } from "@/components/site-header";
import { JurorPanel } from "./juror-panel";

export default function JuryPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-28 pb-24 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Jury</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Register, stake, and vote one person, one vote on disputed markets -
          commit now, reveal once the window opens.
        </p>
        <div className="mt-10">
          <JurorPanel />
        </div>
      </main>
    </div>
  );
}
