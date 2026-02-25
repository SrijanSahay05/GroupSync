#!/bin/bash
# ============================================================================
# FORGE — API Service Entrypoint
# ============================================================================
set -e

# Activate virtual environment
source /opt/venv/bin/activate

echo "🔧 FORGE API — Starting up..."

# 1. Wait for Postgres
echo "⏳ Waiting for PostgreSQL..."
/app/scripts/wait_for_it.sh ${POSTGRES_HOST}:${POSTGRES_PORT} -t 60

# 2. Wait for Redis
echo "⏳ Waiting for Redis..."
/app/scripts/wait_for_it.sh ${REDIS_HOST}:${REDIS_PORT} -t 30

# 3. Run migrations
echo "🔄 Running database migrations..."
python manage.py migrate --noinput

# 4. Collect static files
echo "📦 Collecting static files..."
python manage.py collectstatic --noinput

# 5. Create superuser if not exists
echo "👤 Checking superuser..."
python manage.py shell -c "
from django.contrib.auth import get_user_model
User = get_user_model()
email = '${DJANGO_SUPERUSER_EMAIL}'
password = '${DJANGO_SUPERUSER_PASSWORD}'
if email and password and not User.objects.filter(email=email).exists():
    User.objects.create_superuser(email=email, password=password)
    print(f'  ✔ Superuser {email} created')
else:
    print(f'  ℹ Superuser {email} already exists or not configured')
"

# 6. Start server
if [ "$DJANGO_ENV" = "production" ]; then
    echo "🚀 Starting Gunicorn (production)..."
    exec gunicorn config.wsgi:application \
        --bind 0.0.0.0:${API_PORT:-8000} \
        --workers 4 \
        --worker-class gthread \
        --threads 2 \
        --timeout 60 \
        --access-logfile - \
        --error-logfile -
else
    echo "🚀 Starting Django development server..."
    exec python manage.py runserver 0.0.0.0:${API_PORT:-8000}
fi
