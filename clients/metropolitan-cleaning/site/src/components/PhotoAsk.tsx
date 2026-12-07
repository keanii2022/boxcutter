import { business } from '../business'
import { CameraIcon, MailIcon, MessageIcon } from './Icons'

// Phones can open their texting app; the visitor adds the photo there (a link cannot attach one).
const canText = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
// Blank lines to fill in, so the owner gets a name and a place with the photo instead of a bare picture.
const OPENER = ['Hi, here’s a photo of what needs cleaning.', '', 'Name: ', 'Address: ', 'What it is: ', 'Best time to call: '].join('\n')

// The lowest-effort way to start: no form, just a photo of the spot.
export default function PhotoAsk() {
  const textHref = `${business.smsHref}?&body=${encodeURIComponent(OPENER)}`
  const mailHref = `mailto:${business.email}?subject=${encodeURIComponent('Photo of what needs cleaning')}&body=${encodeURIComponent(OPENER)}`
  return (
    <div className="photo-ask glass reveal">
      <span className="photo-ask-icon" aria-hidden="true">
        <CameraIcon size={24} />
      </span>
      <div className="grid gap-1.5">
        <h2 className="h3 m-0">Send a photo of what needs cleaning.</h2>
        <p className="muted m-0 text-[15px]">
          {canText ? 'Text it to us. We’ll reply about a free walkthrough.' : `Text it to ${business.phoneDisplay} or email it. We’ll reply about a free walkthrough.`}
        </p>
      </div>
      {canText ? (
        <a className="btn btn-red" href={textHref}>
          <MessageIcon /> Text a photo
        </a>
      ) : (
        <a className="btn btn-red" href={mailHref}>
          <MailIcon /> Email a photo
        </a>
      )}
    </div>
  )
}
