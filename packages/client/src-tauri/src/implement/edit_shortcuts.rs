// AppKit normally dispatches these shortcuts through the Edit menu. Route the
// same actions through the responder chain without exposing clipboard IPC.
use block2::RcBlock;
use objc2::{sel, MainThreadMarker};
use objc2_app_kit::{NSApplication, NSEvent, NSEventMask, NSEventModifierFlags as Flags};
use std::ptr::{null_mut, NonNull};

pub fn install() {
    let handler = RcBlock::new(|event: NonNull<NSEvent>| {
        // SAFETY: AppKit lends a valid event for the duration of this callback.
        let key = unsafe { event.as_ref() };
        let modifiers = key.modifierFlags();
        if !modifiers.contains(Flags::Command)
            || modifiers.intersects(Flags::Shift | Flags::Control | Flags::Option)
        {
            return event.as_ptr();
        }
        let Some(mtm) = MainThreadMarker::new() else {
            return event.as_ptr();
        };
        let action = match key
            .charactersIgnoringModifiers()
            .as_deref()
            .map(ToString::to_string)
            .as_deref()
        {
            Some("c") => sel!(copy:),
            Some("x") => sel!(cut:),
            Some("v") => sel!(paste:),
            _ => return event.as_ptr(),
        };
        let app = NSApplication::sharedApplication(mtm);
        // SAFETY: Standard single-argument actions with nil target and sender.
        if unsafe { app.sendAction_to_from(action, None, None) } {
            null_mut()
        } else {
            event.as_ptr()
        }
    });
    // SAFETY: This application-local monitor lasts for the process lifetime.
    // Return only the original event or null when the responder handled it.
    unsafe {
        let _ =
            NSEvent::addLocalMonitorForEventsMatchingMask_handler(NSEventMask::KeyDown, &handler);
    }
}
