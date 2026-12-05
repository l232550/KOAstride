# KOAstride
## Project Brief & Master Development Specification
**Project Name:** KOAstride  
**Tagline:** Move. Think. Progress.  
**Project Type:** Browser-Based Physiotherapy Exergame  
**Primary Target Condition:** Knee Osteoarthritis (KOA)  
**Development Approach:** Solo development with AI-assisted coding tools  
**Developer:** Software Engineering student  
**Physiotherapy Domain Expert:** MS Physiotherapy student

---

# 1. Project Overview
KOAstride is a low-cost, webcam-based physiotherapy exergame designed primarily for people with Knee Osteoarthritis (KOA).
The application combines physical rehabilitation exercises with cognitive training activities through interactive game mechanics.
Instead of simply asking patients to perform repetitive knee exercises, KOAstride transforms physiotherapy exercises into engaging game activities. Patients use their own body movements, captured through an ordinary computer webcam, to interact with the game.
The application will use computer vision and human pose estimation to detect body landmarks, particularly the hip, knee and ankle. These landmarks will be used to calculate knee joint angles and interpret the patient's movements.

**The project's distinguishing feature is its cognitive training layer.**
Patients will not only perform physical exercises but will also complete cognitive challenges involving memory, attention, pattern recognition, rule-following and cognitive flexibility while exercising.
The intention is to combine physical rehabilitation and cognitive-motor training in an affordable, accessible and engaging application.

# 2. Project Goals
The primary goals are:
1. Develop a browser-based physiotherapy game that uses an ordinary webcam.
2. Track the patient's body movements using markerless human pose estimation.
3. Calculate knee angles using hip, knee and ankle landmarks.
4. Convert detected knee movements into interactive game controls.
5. Incorporate multiple physiotherapy exercises appropriate for KOA rehabilitation.
6. Introduce progressive stages and difficulty levels.
7. Integrate cognitive challenges into physical exercises.
8. Provide real-time visual feedback about exercise performance.
9. Track exercise repetitions, movement accuracy, scores and session progress.
10. Keep the application affordable by relying on free and open-source technologies.

# 3. Target Users

**Primary users:**
- People diagnosed with knee osteoarthritis.
- Older adults who need accessible home-based knee rehabilitation.
- Patients performing physiotherapy exercises under professional guidance.

**Secondary users:**
- Physiotherapists who want to review exercise performance and patient progress.
- Physiotherapy students and researchers interested in cognitive-motor rehabilitation.

Other neurological rehabilitation applications, including stroke rehabilitation, may be considered in the future. However, the initial development scope should remain focused on knee osteoarthritis.

# 4. Platform and Application Requirements
KOAstride must be developed as a browser-based web application.

The patient should be able to open the application through a URL using a modern browser, preferably Google Chrome or Microsoft Edge.

The initial application should:
- Run directly inside the browser.
- Request webcam permission from the patient.
- Process camera frames locally.
- Display the patient's detected pose and movement feedback.
- Run game mechanics in real time.
- Store relevant progress information locally.
- Avoid requiring a dedicated desktop installation.

The application should be responsive to different screen sizes where practical, although its primary target is a desktop or laptop with a webcam.

# 5. Technology Stack

Use the following proposed technology stack unless a technical limitation justifies a change.

| Component | Technology | Purpose |
|---|---|---|
| Programming language | TypeScript | Main application and game logic |
| Frontend tooling | Vite | Development server and production builds |
| Game engine | Phaser 3 | 2D game scenes, animations and interactions |
| Computer vision | MediaPipe Tasks Vision | Browser-based pose estimation |
| Pose detection | Pose Landmarker | Detect body landmarks |
| Interface | HTML and CSS | Menus, dashboards and settings |
| Local database | IndexedDB | Store progress and session information |
| Version control | Git and GitHub | Source code management |

### Important technology considerations
- Do not use Pygame because the application is browser-based.
- Do not introduce Python or OpenCV unless a genuine technical requirement emerges.
- Prefer browser-native camera access through the MediaDevices API.
- Use MediaPipe's browser-compatible pose estimation implementation.
- Use Phaser for the actual game mechanics, rather than trying to implement an entire game engine from scratch.
- Keep the architecture modular so individual components can be developed and tested independently.

# 6. Webcam and Pose Tracking
Webcam-based movement tracking is a fundamental requirement.
The application should use the patient's webcam to detect their body position and estimate relevant joint movements.

### Required functionality
1. Request permission to access the webcam.
2. Display a live camera preview.
3. Detect relevant body landmarks.
4. Identify the hip, knee and ankle landmarks.
5. Calculate the knee angle from the detected landmarks.
6. Track knee movement continuously.
7. Display the detected pose or relevant landmarks on screen.
8. Provide feedback when the patient performs an exercise.
9. Handle situations where landmarks cannot be detected reliably.

### Knee-angle calculation
The knee angle should be calculated using the hip, knee and ankle landmarks.
The system should account for landmark visibility and detection confidence.
Do not treat unreliable landmark detection as a successful repetition.
The application should support calibration and a guided camera-positioning process where appropriate.

**Important:** Webcam-based 2D pose estimation has limitations. Accuracy depends on camera placement, lighting, clothing, body orientation and exercise type. The system must not claim clinically accurate measurements without validation against a manual goniometer.

# 7. Physiotherapy Game Mechanics
The game should contain multiple exercise-based activities.
The original proposal identifies the following four examples:

### Game 1: Kick the Ball
**Exercise:** Seated knee extension.
- The patient extends their knee.
- The system detects the knee movement.
- Extending the knee moves a character or kicks a ball.
- Holding the required position fills a power bar.
- Correct repetitions earn points.

### Game 2: Climb the Hill
**Exercise:** Mini-squat or sit-to-stand.
- The patient performs the prescribed movement.
- Correct repetitions move a character uphill.
- The application provides gentle corrective feedback.
- Difficulty can progress as the patient improves.

### Game 3: Open the Gate
**Exercise:** Heel slides or knee flexion.
- The patient performs knee flexion.
- The application tracks the movement.
- Reaching an appropriate target angle opens a virtual gate.

### Game 4: Steady the Boat
**Exercise:** Single-leg balance.
- The patient maintains the prescribed balance position.
- The application monitors the relevant movement indicators.
- Maintaining the position keeps a virtual boat level.

All exercises, movement thresholds, progression rules and safety requirements must be approved by the physiotherapy domain expert.

# 8. Cognitive Training Layer
The cognitive layer is the most important distinguishing feature of KOAstride.
The application must not become merely a webcam-based knee exercise counter.
It should combine physical exercises with cognitive activities.

The original proposal identifies the following cognitive tasks:

### A. Memory Sequence
- Display a short sequence of symbols, colors or objects.
- Ask the patient to remember the sequence.
- Require the patient to reproduce the sequence using prescribed knee movements or large on-screen choices.
- Begin with simple sequences.
- Gradually increase sequence complexity when appropriate.

### B. Rule Following
- Display different colored visual cues.
- Instruct the patient to extend their knee only when a particular color appears.
- For example, extend on blue and remain still on red.
- Measure both movement and cognitive accuracy.

### C. Rule Switching
- Introduce a rule during gameplay.
- Change the rule after the patient becomes familiar with it.
- Require the patient to adapt to the new instruction.
- Measure whether the patient follows the updated rule.

### D. Attention and Counting

- Introduce simple counting or calculation challenges.
- Let the patient select answers through an appropriate movement or large on-screen choice.
- Ensure the cognitive task does not interfere excessively with safe movement.

### E. Adaptive Cognitive Difficulty
Cognitive difficulty should increase only after the patient demonstrates appropriate physical performance in single-task mode.
If movement quality deteriorates under cognitive load, reduce the cognitive demand.
Track physical accuracy and cognitive accuracy separately.

# 9. Stages and Level Progression
The application should have a structured progression system.

A possible initial structure:

**Stage 1: Learn the Movement**
- Demonstrate the exercise.
- Show clear instructions.
- Allow the patient to imitate the demonstrated movement.
- Provide basic feedback.

**Stage 2: Independent Exercise**
- Reduce the amount of guidance.
- Ask the patient to perform repetitions independently.
- Track movement quality and completion.

**Stage 3: Cognitive Introduction**
- Introduce simple memory or color-recognition tasks.
- Combine them with familiar physical movements.

**Stage 4: Dual-Task Challenges**
- Introduce changing rules and longer memory sequences.
- Monitor physical and cognitive performance independently.

**Stage 5: Progressive Challenges**
- Adjust difficulty according to the patient's demonstrated performance.
- Avoid increasing difficulty simply because the patient completed a level quickly.

These are proposed game progression stages, not clinically approved rehabilitation stages. The physiotherapy domain expert must approve the final exercise progression.

# 10. Patient Progress and Feedback
The application should provide meaningful feedback.

Potential features include:
- Repetition counter.
- Knee-angle display.
- Exercise completion status.
- Movement accuracy.
- Cognitive task accuracy.
- Game score.
- Points and rewards.
- Session duration.
- Exercise history.
- Progress charts.
- Achievement badges.

The application should also include a pain check-in before and after a session using a 0–10 scale, as proposed in the original document.
Progress information should be stored locally in the initial version.

# 11. Privacy and Data Protection

Privacy is a strict technical requirement.
The application must process webcam frames locally inside the patient's browser.

**The actual webcam video must never be uploaded, transmitted, recorded or stored.**

Requirements:
1. Access the camera only after explicit user permission.
2. Process video frames in the browser.
3. Do not implement video recording.
4. Do not upload webcam frames to a backend or cloud service.
5. Do not transmit camera data to third-party APIs.
6. Do not store actual video frames or recordings.
7. Stop the webcam stream when the patient ends the session or leaves the camera-dependent experience.
8. Store only necessary exercise-related information locally.

Permitted local information may include:
- Knee-angle measurements.
- Exercise repetitions.
- Session duration.
- Game scores.
- Movement accuracy.
- Cognitive task performance.
- Pain check-in responses.
- Exercise history.

The application should not require a backend server for its initial functionality.

# 12. User Interface and Visual Theme
The application should look like a friendly rehabilitation game rather than a traditional hospital management system.

Suggested visual direction:
- Friendly and welcoming.
- Simple 2D environments.
- Nature-inspired colors.
- Soft greens, blues and teal.
- Large readable text.
- Clear instructions.
- Large interactive buttons.
- Friendly characters and animations.
- Simple progress indicators.

The interface must be accessible to older adults who may not be comfortable with complex technology.

Avoid:
- Excessively complicated menus.
- Small text.
- Overloaded dashboards.
- Distracting animations.
- Excessive visual effects.
- Unnecessary controls.

# 13. Game Inspiration

Reference game: WebCam Mania 4
https://share.google/pahFUZ6T1oTe8rHyd

Use this game as inspiration for webcam-based interaction and the concept of controlling game activities through body movements.

However, KOAstride should have its own:
- Visual identity.
- Game mechanics.
- Exercise activities.
- Cognitive challenges.
- Interface.
- Animations.
- Progression system.

Do not simply reproduce the reference game's design or assets.
The primary difference is that KOAstride must interpret specific physiotherapy-related movements rather than relying solely on general body movement interaction.

# 14. Safety and Clinical Considerations
The application is intended as a physiotherapy support and exercise engagement tool, not an autonomous medical diagnostic system.

The physiotherapy domain expert must determine:
- Appropriate exercises.
- Safe movement ranges.
- Exercise repetitions.
- Exercise duration.
- Progression thresholds.
- Pain-related stop conditions.
- Appropriate cognitive task difficulty.

Additional requirements:
- Include clear exercise instructions.
- Provide a way to stop an exercise or session.
- Include pain monitoring.
- Avoid encouraging movements outside prescribed ranges.
- Reduce cognitive difficulty when movement quality deteriorates.
- Provide appropriate warnings when tracking confidence is insufficient.
- Do not present automated feedback as a clinical diagnosis.

Clinical validation and testing should be conducted before the application is used as a rehabilitation intervention with patients.

# 15. Development Strategy
Development should happen incrementally.
Do not attempt to generate the entire application in one step.
Suggested development phases:

**Phase 1: Project Setup**
- Initialize the TypeScript and Vite project.
- Configure Phaser.
- Establish the project folder structure.
- Create the basic application interface.

**Phase 2: Webcam Integration**
- Implement webcam permission handling.
- Display the camera preview.
- Integrate MediaPipe Pose Landmarker.
- Display detected landmarks.
- Test real-time performance.

**Phase 3: Knee Movement Analysis**
- Extract hip, knee and ankle landmarks.
- Implement knee-angle calculations.
- Implement tracking confidence checks.
- Develop calibration and camera-positioning guidance.
- Test against known reference measurements.

**Phase 4: First Playable Game**
- Implement the Kick the Ball exercise.
- Connect knee extension to game interaction.
- Add repetition counting.
- Add basic scoring and feedback.

**Phase 5: Additional Exercises**
- Implement the other physiotherapy game activities.
- Add exercise-specific tracking and feedback.

**Phase 6: Cognitive Layer**
- Implement memory sequences.
- Implement color-based rule following.
- Implement rule switching.
- Introduce cognitive performance tracking.

**Phase 7: Progression and Adaptation**
- Implement stages and levels.
- Add adaptive physical and cognitive difficulty.
- Introduce session history and progress charts.

**Phase 8: Testing and Refinement**
- Test different webcams and browser configurations.
- Evaluate pose tracking under different conditions.
- Compare knee-angle measurements against a manual goniometer.
- Test usability and accessibility.
- Conduct physiotherapy-related validation with the domain expert.

# 16. Development Constraints
The following constraints must guide implementation:
- The developer is working independently.
- Prefer free and open-source libraries.
- Avoid paid APIs and subscription-based services.
- Avoid unnecessary backend infrastructure.
- Do not introduce unnecessary complexity.
- Prefer modular, maintainable TypeScript code.
- Keep webcam processing local.
- Prioritize reliable movement tracking over visual effects.
- Prioritize patient safety and accessibility.
- Use AI coding assistance to accelerate development, not to bypass technical understanding.

# 17. Initial Development Priorities
The first working prototype should contain only:
1. A basic application landing screen.
2. A webcam permission and setup screen.
3. A live camera preview.
4. MediaPipe pose detection.
5. Visible hip, knee and ankle landmarks.
6. Real-time knee-angle calculation.
7. A basic exercise instruction screen.
8. One playable exercise: Kick the Ball.
9. A repetition counter.
10. Basic feedback and scoring.
11. A session completion screen.

Do not implement every exercise, cognitive challenge or advanced progression feature before the initial webcam tracking and game interaction work reliably.

# 18. Instructions to the AI Coding Agent
You are assisting with the development of KOAstride, a browser-based physiotherapy exergame.
Before writing code:

1. Read and understand this project specification.
2. Inspect the existing repository and its files.
3. Identify whether a project has already been initialized.
4. Propose a clean and maintainable architecture.
5. Explain the purpose of each major technology.
6. Identify technical risks, especially around webcam processing and pose estimation.
7. Present an incremental development plan.

During development:
- Work in small, testable increments.
- Do not overwrite existing working code unnecessarily.
- Do not introduce libraries without explaining why they are needed.
- Do not fabricate clinical requirements or exercise thresholds.
- Ask for clarification when a requirement requires physiotherapy expertise.
- Keep technical implementation decisions separate from clinical decisions.
- Explain important architectural decisions.
- Test each major feature before proceeding to the next.

**Most importantly:** Build a working, reliable webcam-controlled rehabilitation game first. Add complexity gradually.
The goal is not merely to produce an attractive game interface. The goal is to create a functional, affordable and privacy-conscious physiotherapy exergame that meaningfully combines physical exercise with cognitive training.

---

**End of Project Specification**