#!/usr/bin/env bash
# Builds a 40-second test meeting video: two slides with text + spoken Arabic and English.
set -euo pipefail
out=${1:-test.mp4}
espeak-ng -v ar -s 135 -w a1.wav "صباح الخير. نراجع اليوم خطة المبيعات للعام القادم. اتفقنا على زيادة الميزانية بنسبة عشرة بالمئة. سيقوم أحمد بإرسال التقرير يوم الخميس."
espeak-ng -v en -s 150 -w a2.wav "The quarterly revenue reached four point two million. We decided to open the new branch in Lusail. Sarah will prepare the budget by next week."
ffmpeg -y -loglevel error -i a1.wav -i a2.wav -filter_complex "[0:a][1:a]concat=n=2:v=0:a=1,apad=whole_dur=40[a]" -map "[a]" -ar 44100 -ac 2 speech.wav
F=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
ffmpeg -y -loglevel error -f lavfi -i "color=c=white:s=1280x720:d=40:r=15" -i speech.wav -vf "\
drawtext=fontfile=$F:text='Quarterly Revenue Review':x=80:y=100:fontsize=60:fontcolor=0x0B6E69:enable='lt(t,20)',\
drawtext=fontfile=$F:text='Revenue 4.2M  (+12%)':x=80:y=260:fontsize=52:fontcolor=black:enable='lt(t,20)',\
drawtext=fontfile=$F:text='Ahmed Khalid':x=80:y=600:fontsize=36:fontcolor=0x333333,\
drawtext=fontfile=$F:text='Lusail Branch Launch Plan':x=80:y=100:fontsize=60:fontcolor=0x0B6E69:enable='gte(t,20)',\
drawtext=fontfile=$F:text='Budget approved by board':x=80:y=260:fontsize=52:fontcolor=black:enable='gte(t,20)'" \
  -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 96k -shortest "$out"
ls -la "$out"
