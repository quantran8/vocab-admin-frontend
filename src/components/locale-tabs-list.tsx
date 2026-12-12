import { TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMeta } from '@/lib/use-meta'

/** One tab per content locale the backend supports. Wraps, since a dozen don't fit one row on a narrow screen. */
export function LocaleTabsList() {
  const { locales } = useMeta()
  return (
    <TabsList className="h-auto! flex-wrap justify-start">
      {locales.map((locale) => <TabsTrigger key={locale} value={locale} className="h-6 flex-none px-2">{locale}</TabsTrigger>)}
    </TabsList>
  )
}
