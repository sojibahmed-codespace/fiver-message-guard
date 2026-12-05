import { PageHeader, cardCls } from "@/components/admin/styles";
import { getDictionary } from "@/lib/data";
import { removeWord } from "../../actions";
import AddWordsForm from "./AddWordsForm";

export default async function DictionaryAdmin() {
  const words = await getDictionary();
  return (
    <>
      <PageHeader
        title="Dictionary"
        description="Words the spell checker should always accept, such as brand names, tools and technical terms."
      />
      <div className={`${cardCls} mb-6 p-4`}>
        <AddWordsForm />
      </div>
      <div className={`${cardCls} p-4`}>
        {words.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-500">No words added yet.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {words.map((w) => (
              <form key={w} action={removeWord} className="flex items-center gap-1 rounded-full bg-neutral-100 py-1 pl-3 pr-1 text-sm dark:bg-neutral-800">
                <input type="hidden" name="word" value={w} />
                {w}
                <button
                  aria-label={`Remove ${w}`}
                  className="grid h-5 w-5 place-items-center rounded-full text-neutral-400 hover:bg-neutral-200 hover:text-neutral-800 dark:hover:bg-neutral-700 dark:hover:text-white"
                >
                  ×
                </button>
              </form>
            ))}
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-neutral-500">{words.length} word{words.length === 1 ? "" : "s"}.</p>
    </>
  );
}
