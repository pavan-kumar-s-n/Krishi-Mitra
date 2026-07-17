"""Authentication route blueprint.

Handles signup, login, and logout using Flask-Login sessions backed
by the local SQLite user store (app.services.auth_service).
"""

import logging

from flask import (
    Blueprint, current_app, flash, redirect, render_template,
    request, url_for
)
from flask_login import current_user, login_required, login_user, logout_user

from app.services.auth_service import AuthError

logger = logging.getLogger(__name__)

auth_bp = Blueprint('auth', __name__)


@auth_bp.route('/signup', methods=['GET', 'POST'])
def signup():
    """Render the signup form and handle account creation."""
    if current_user.is_authenticated:
        return redirect(url_for('main.index'))

    if request.method == 'POST':
        username = request.form.get('username', '')
        email = request.form.get('email', '')
        password = request.form.get('password', '')
        confirm = request.form.get('confirm_password', '')

        if password != confirm:
            flash("Passwords don't match.", 'error')
            return render_template('signup.html', username=username, email=email)

        try:
            user = current_app.auth_service.register(username, email, password)
        except AuthError as exc:
            flash(str(exc), 'error')
            return render_template('signup.html', username=username, email=email)

        login_user(user, remember=True)
        logger.info("User signed up and logged in: %s", user.username)
        return redirect(url_for('main.index'))

    return render_template('signup.html')


@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    """Render the login form and handle authentication."""
    if current_user.is_authenticated:
        return redirect(url_for('main.index'))

    if request.method == 'POST':
        identifier = request.form.get('identifier', '')
        password = request.form.get('password', '')

        try:
            user = current_app.auth_service.authenticate(identifier, password)
        except AuthError as exc:
            flash(str(exc), 'error')
            return render_template('login.html', identifier=identifier)

        login_user(user, remember=True)
        logger.info("User logged in: %s", user.username)
        return redirect(url_for('main.index'))

    return render_template('login.html')


@auth_bp.route('/logout')
@login_required
def logout():
    """Log the current user out and return to the login page."""
    logger.info("User logged out: %s", getattr(current_user, 'username', '?'))
    logout_user()
    return redirect(url_for('auth.login'))
