// Private visual tests only. Godot 4.8 calls activateApplication and
// makeKeyAndOrderFront: before the project or its C# code starts.
#import <AppKit/AppKit.h>
#import <objc/runtime.h>
#include <unistd.h>

static void replace(Class cls, SEL selector, id block) {
    Method method = class_getInstanceMethod(cls, selector);
    if (!method) {
        fprintf(stderr, "Unsupported Godot window API (%s). Check the Mac export template.\n",
                sel_getName(selector));
        _exit(1);
    }
    class_replaceMethod(cls, selector, imp_implementationWithBlock(block), method_getTypeEncoding(method));
}

__attribute__((constructor)) static void prepareStudy(void) {
    unsetenv("DYLD_INSERT_LIBRARIES"); // Never pass this helper to another process.
    Class app = objc_getClass("GodotApplication");
    Class window = objc_getClass("GodotWindow");
    if (!app || !window) {
        fprintf(stderr, "Expected the native Godot Mac application and window classes.\n");
        _exit(1);
    }

    // Leave the Metal view and its drawable size intact. Only change how this
    // instance participates in the Dock, application activation and window list.
    SEL policy = @selector(setActivationPolicy:);
    BOOL (*setPolicy)(id, SEL, NSApplicationActivationPolicy) =
        (void *)class_getMethodImplementation(app, policy);
    replace(app, policy, ^BOOL(id instance, NSApplicationActivationPolicy requested) {
        return setPolicy(instance, policy, NSApplicationActivationPolicyAccessory);
    });
    replace(app, sel_registerName("activateApplication"), ^(id instance) {});
    replace(window, @selector(makeKeyAndOrderFront:), ^(id instance, id sender) {});
    replace(window, @selector(orderWindow:relativeTo:), ^(id instance, NSWindowOrderingMode mode, NSInteger other) {});

    // Catch changes in AppKit or the engine that would defeat a quiet run.
    @autoreleasepool {
        NSNotificationCenter *events = NSNotificationCenter.defaultCenter;
        for (NSString *name in @[NSApplicationWillBecomeActiveNotification, NSWindowDidBecomeKeyNotification,
                                 NSWindowDidChangeOcclusionStateNotification]) {
            [events addObserverForName:name object:nil queue:nil usingBlock:^(NSNotification *event) {
                if ([event.name isEqual:NSWindowDidChangeOcclusionStateNotification] &&
                    !([(NSWindow *)event.object occlusionState] & NSWindowOcclusionStateVisible)) return;
                fprintf(stderr, "Hidden Metal test interrupted by %s. Check the window guard.\n", event.name.UTF8String);
                _exit(1);
            }];
        }
    }
    fprintf(stderr, "Hidden Metal guard ready (pid %d)\n", getpid());
}
