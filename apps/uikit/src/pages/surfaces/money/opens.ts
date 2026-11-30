// In the app these buttons go to another page; in the kit they say where, and stay.
import { toast } from "@bluechip/ui/components/toast"

export const opens = (where: string) => () => {
  toast(`Opens ${where}`)
}
